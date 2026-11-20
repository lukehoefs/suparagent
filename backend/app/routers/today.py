"""The Today page (the home, design: Today.html): what is running right now, the whole Today
brief, and how much was done today.

Every route only reads. They are owner and admin only, like /needs-you: none is in the chat
scope (auth/policy.py lists what is). All need local access, like /threads, whose rows they read.
"""
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import and_, exists, func, select

from app.db.models import Approval, Event, Routine, RoutineRun, Thread, Turn, WorkItem, WorkItemRun
from app.routers.needs_you import get_service
from app.routers.threads import get_runtime
from app.schemas.thread import ApprovalResponse
from app.services import approval_scopes
from app.services import thread_store as store
from app.services.local_access_policy import require_local_access
from app.services.thread_runtime import ThreadRuntime
from app.team import needs_you

router = APIRouter(prefix="/today", tags=["Today"], dependencies=[Depends(require_local_access)])

# At most this many running answers that wait for nothing are listed. Every answer with a call
# waiting is listed whatever the count: those are the ones the person must see. A conversation
# runs one answer at a time.
RUNNING_LIMIT = 50
# The brief lists up to this many of what waits (engines, questions, routines, repeated
# failures), plus every waiting call and every event of today; the card in the chat keeps its
# own six.
BRIEF_ROWS = 100
# Rows the Today page reads from elsewhere or does not show: tasks come from the task board,
# routine results from the routine runs, and the inbox is left to the chat's card.
LEFT_OUT = frozenset({"due", "routine_completed", "gmail_message"})
# Rows never cut by BRIEF_ROWS: every waiting call (GET /today/running lists them too; these are
# the page's fallback), and today's events (at most 30, the calendar read's own cap).
UNCAPPED = frozenset({"approval", "calendar_event"})
# A running answer's current step is one line of at most this many characters.
STEP_MAX_CHARS = 120
# How far back GET /today/summary counts. A day starts at most a day ago in any time zone; the
# rest is room for a clock that is off, and keeps the counts cheap.
SUMMARY_MAX_DAYS = 7


class RunningTurn(BaseModel):
    thread_id: int
    turn_id: int
    # chat | job | room | room_member | team_notices
    kind: str
    title: str | None
    agent_id: int | None
    room_id: int | None
    job_id: int | None
    started_at: datetime
    # Who started it: person, routine, outside (a webhook) or peer (another agent); null for
    # turns from before this was recorded.
    origin: str | None
    # The tool calls in this answer that wait for the person, oldest first. Only a running
    # answer's calls can be answered, so these are exactly the ones that can be. Each call's
    # `scopes` are the answers this turn accepts: `once` only in a room, a team job, a notice or
    # a turn a person did not start (a routine, a webhook, a restricted device), as in the chat.
    approvals: list[ApprovalResponse]
    # What the answer is doing now: the one-line summary of its latest tool call (else the tool's
    # name), at most STEP_MAX_CHARS; null before its first tool call.
    current_step: str | None = None


class DoneToday(BaseModel):
    # Answers that finished well since `since` (cache keep-alive pings left out), whoever started
    # them: a routine run's or a task's answer is counted here too.
    turns: int
    # Routine runs that completed since `since` (a task's own runs are left out: see `tasks`).
    routine_runs: int
    # Tasks moved to Done since `since` (and still there).
    tasks: int


class TodaySummary(BaseModel):
    done_today: DoneToday
    # The start the counts were read from, in UTC.
    since: datetime


def _step(summary: object, name: object) -> str | None:
    """One line saying what a tool call does: its stored summary, else its name."""
    for text in (summary, name):
        if isinstance(text, str) and (flat := " ".join(text.split())):
            return flat if len(flat) <= STEP_MAX_CHARS else flat[: STEP_MAX_CHARS - 1].rstrip() + "…"
    return None


async def _current_steps(db, turn_ids: list[int]) -> dict[int, str]:
    """Each turn's latest `tool.started`, read in one statement (the newest per turn by its
    thread's event order, through the turn index), with only its summary and name."""
    if not turn_ids:
        return {}
    newest = (
        select(Event.turn_id.label("turn_id"), func.max(Event.seq).label("seq"))
        .where(Event.turn_id.in_(turn_ids), Event.type == "tool.started")
        .group_by(Event.turn_id)
        .subquery()
    )
    rows = await db.execute(
        select(Event.turn_id, Event.data["summary"].as_string(), Event.data["name"].as_string())
        .join(newest, and_(Event.turn_id == newest.c.turn_id, Event.seq == newest.c.seq))
    )
    return {turn_id: step for turn_id, summary, name in rows if (step := _step(summary, name))}


@router.get("/running", response_model=list[RunningTurn])
async def running(rt: ThreadRuntime = Depends(get_runtime)):
    """Every conversation with an answer being worked on right now, newest first, each with the
    tool calls in it that wait for the person and its current step. Every answer with a waiting
    call is listed; of the rest, the RUNNING_LIMIT newest."""
    waits = exists().where(Approval.turn_id == Turn.id, Approval.status == "pending")
    listed = (select(Turn, Thread)
              .join(Thread, Thread.id == Turn.thread_id)
              .where(Thread.owner_id == rt.owner_id, Turn.status == "running")
              .order_by(Turn.started_at.desc(), Turn.id.desc()))
    async with rt.session() as db:
        waiting_rows = (await db.execute(listed.where(waits))).all()
        other_rows = (await db.execute(listed.where(~waits).limit(RUNNING_LIMIT))).all()
        # A call answered between the two reads may list its answer twice: keep it once.
        by_turn = {turn.id: (turn, thread) for turn, thread in [*waiting_rows, *other_rows]}
        rows = sorted(by_turn.values(), key=lambda row: (row[0].started_at, row[0].id), reverse=True)
        turn_ids = list(by_turn)
        pending = list((await db.execute(
            select(Approval)
            .where(Approval.turn_id.in_(turn_ids), Approval.status == "pending")
            .order_by(Approval.created_at, Approval.id)
        )).scalars()) if turn_ids else []
        steps = await _current_steps(db, turn_ids)
    # The answers each card may offer, as the runtime will accept them (approval_scopes.allows_in):
    # a routine, room or team turn offers Allow once only, never hour or thread.
    scoped = {turn.id: approval_scopes.allows_in(thread, turn.origin) for turn, thread in rows}
    waiting: dict[int, list[ApprovalResponse]] = {}
    for approval in pending:
        response = (ApprovalResponse.model_validate(approval) if scoped.get(approval.turn_id)
                    else ApprovalResponse.shared(approval))
        waiting.setdefault(approval.turn_id, []).append(response)
    return [
        RunningTurn(
            thread_id=thread.id, turn_id=turn.id, kind=thread.kind, title=thread.title,
            agent_id=thread.agent_id, room_id=thread.room_id, job_id=thread.job_id,
            started_at=turn.started_at, origin=turn.origin, approvals=waiting.get(turn.id, []),
            current_step=steps.get(turn.id),
        )
        for turn, thread in rows
    ]


@router.get("/summary", response_model=TodaySummary)
async def summary(
    since: datetime = Query(description="The start of the person's day, ISO 8601 (a time without a zone is UTC)."),
    rt: ThreadRuntime = Depends(get_runtime),
):
    """How much was done since `since` (the start of today in the person's time zone, which the
    page knows): answers finished well, routine runs completed and tasks moved to Done. Three
    separate measures, not parts of one total: a routine run's answer is also a turn. Only counts,
    read in three statements. `since` may reach back SUMMARY_MAX_DAYS at most (422 otherwise)."""
    start = (since if since.tzinfo else since.replace(tzinfo=UTC)).astimezone(UTC)
    if start < datetime.now(UTC) - timedelta(days=SUMMARY_MAX_DAYS):
        raise HTTPException(status_code=422, detail={
            "error_code": "since_too_old",
            "message": f"since must be within the last {SUMMARY_MAX_DAYS} days.",
        })
    async with rt.session() as db:
        turns = await db.scalar(
            select(func.count(Turn.id)).join(Thread, Thread.id == Turn.thread_id).where(
                Thread.owner_id == rt.owner_id, Turn.status == "succeeded", Turn.finished_at >= start,
                store.not_keep_alive_ping(),
            )
        )
        routine_runs = await db.scalar(
            select(func.count(RoutineRun.id)).join(Routine, Routine.id == RoutineRun.routine_id).where(
                Routine.owner_id == rt.owner_id, RoutineRun.state == "completed", RoutineRun.finished_at >= start,
                ~exists().where(WorkItemRun.routine_id == Routine.id),
            )
        )
        tasks = await db.scalar(
            select(func.count(WorkItem.id)).where(WorkItem.owner_id == rt.owner_id, WorkItem.completed_at >= start)
        )
    return TodaySummary(
        done_today=DoneToday(turns=turns or 0, routine_runs=routine_runs or 0, tasks=tasks or 0), since=start
    )


@router.get("/brief")
async def brief(refresh: bool = False, service: needs_you.NeedsYou = Depends(get_service)):
    """The Today brief as GET /needs-you reads it (the same rules and no side effects), with the
    rows the Today page shows: every waiting call, every event of today, and up to BRIEF_ROWS of
    the rest of what waits instead of the card's six (`more` counts the rest of what waits that
    is left out). Due tasks, routine completions and inbox messages are left out: the page reads
    the task board and the routine runs itself. Each row names its agent where one is known: the
    agent of its conversation, else of its routine, else of its task (`agent_id`, null when none).
    `refresh` bypasses the short cache of connected apps, as on /needs-you."""
    card = await service.read(refresh=refresh, rows=None)
    items, capped, more = [], 0, 0
    for item in card["items"]:
        if item["kind"] in LEFT_OUT:
            continue
        if item["kind"] in UNCAPPED:
            items.append(item)
        elif capped < BRIEF_ROWS:
            items.append(item)
            capped += 1
        else:
            more += 1
    card["items"], card["more"] = items, more
    owner = service.owner_id
    thread_ids = {i["thread_id"] for i in items if i.get("thread_id")}
    routine_ids = {i["routine_id"] for i in items if i.get("routine_id")}
    task_ids = {i["work_item_id"] for i in items if i.get("work_item_id")}
    async with service.runtime.session() as db:
        threads = dict((await db.execute(select(Thread.id, Thread.agent_id).where(
            Thread.owner_id == owner, Thread.id.in_(thread_ids)))).all()) if thread_ids else {}
        routines = dict((await db.execute(select(Routine.id, Routine.agent_id).where(
            Routine.owner_id == owner, Routine.id.in_(routine_ids)))).all()) if routine_ids else {}
        tasks = dict((await db.execute(select(WorkItem.id, WorkItem.agent_id).where(
            WorkItem.owner_id == owner, WorkItem.id.in_(task_ids)))).all()) if task_ids else {}
    for item in items:
        item["agent_id"] = (threads.get(item.get("thread_id")) or routines.get(item.get("routine_id"))
                            or tasks.get(item.get("work_item_id")))
    return card
