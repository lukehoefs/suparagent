"""The Today page's routes: what is running right now (with the calls that wait in it and each
answer's current step), the whole Today brief with each row's agent, and what was done today. All
only read, need local access and stay admin-only."""
from datetime import UTC, datetime, timedelta, timezone
from uuid import uuid4

import httpx
import pytest
from fastapi import FastAPI
from sqlalchemy import delete, select, update

from app.auth import policy
from app.core.config import settings
from app.db.models import Agent, Routine, RoutineRun, Turn, WorkBoard, WorkColumn, WorkItem, WorkItemRun
from app.routers import needs_you as needs_you_router
from app.routers.threads import get_runtime
from app.routers import today as today_module
from app.routers.today import router as today_router
from app.services import agent_store
from app.services import thread_store as store
from app.team import needs_you
from tests.services.thread_harness import cleanup, owner, rt, sessions  # noqa: F401

T0 = datetime(2026, 11, 16, 9, 0, tzinfo=UTC)
SIGNED_OUT = {"id": "claude", "label": "Claude", "installed": True, "signed_in": False, "limit": None}


@pytest.fixture(autouse=True)
def local_enabled(monkeypatch, tmp_path):
    from app.services import local_claude_runner

    monkeypatch.setattr(settings, "LOCAL_EXECUTION_ENABLED", True)
    monkeypatch.setattr(settings, "FRONTEND_ORIGINS", "http://localhost:3000")
    monkeypatch.setattr(settings, "LOCAL_ALLOWED_HOSTS", "localhost,127.0.0.1,[::1]")
    monkeypatch.setattr(local_claude_runner, "workspace_dir", lambda: tmp_path)


@pytest.fixture(autouse=True)
async def tidy(sessions, owner):
    yield
    async with sessions() as db:
        await db.execute(delete(WorkItemRun).where(WorkItemRun.owner_id == owner))
        ids = select(Routine.id).where(Routine.owner_id == owner)
        await db.execute(delete(RoutineRun).where(RoutineRun.routine_id.in_(ids)))
        await db.execute(delete(Routine).where(Routine.owner_id == owner))
        await db.execute(delete(Agent).where(Agent.owner_id == owner))
        await db.execute(delete(WorkItem).where(WorkItem.owner_id == owner))
        boards = select(WorkBoard.id).where(WorkBoard.owner_id == owner)
        await db.execute(delete(WorkColumn).where(WorkColumn.board_id.in_(boards)))
        await db.execute(delete(WorkBoard).where(WorkBoard.owner_id == owner))
        await db.commit()


def service_for(rt, engines=()):
    async def engines_():
        return list(engines)

    async def issues_():
        return []

    return needs_you.NeedsYou(rt, lambda: T0, engines=engines_, issues=issues_)


def app_for(rt, service=None) -> FastAPI:
    app = FastAPI()
    app.include_router(today_router, prefix="/api/v1")
    app.dependency_overrides[get_runtime] = lambda: rt
    app.dependency_overrides[needs_you_router.get_service] = lambda: service or service_for(rt)
    return app


def client_for(app, *, client=("127.0.0.1", 50000), base_url="http://localhost"):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app, client=client), base_url=base_url)


async def agent_named(sessions, owner, name):
    async with sessions() as db:
        return await agent_store.create_agent(db, owner_id=owner, name=name)


async def running_turn(sessions, rt, agent, title, *, waiting=(), started=None):
    """A conversation of `agent` with an answer running, and pending calls named in `waiting`."""
    thread = await rt.create_thread(agent_id=agent.id if agent else None, title=title)
    async with sessions() as db:
        turn = await store.start_turn(db, thread.id, "go", owner_instance="t", origin="person")
        approvals = [
            await store.create_approval(
                db, thread_id=thread.id, turn_id=turn.id, request_id=uuid4().hex, tool=tool,
                input={"command": f"{tool} now"}, summary=f"{tool} now", kind="command",
                owner_token=turn.owner_token, tool_summary="Runs a command.", risk="changes")
            for tool in waiting
        ]
    if started is not None:
        async with sessions() as db:
            await db.execute(update(Turn).where(Turn.id == turn.id).values(started_at=started))
            await db.commit()
    return thread, turn, approvals


ROUTES = [("GET", "/api/v1/today/running"), ("GET", "/api/v1/today/brief"), ("GET", "/api/v1/today/summary")]


@pytest.mark.parametrize("method,path", ROUTES)
async def test_every_route_refuses_anyone_but_this_machine(rt, method, path):
    app = app_for(rt)
    for kwargs in (dict(client=("203.0.113.9", 50000)), dict(base_url="http://evil.example")):
        async with client_for(app, **kwargs) as remote:
            assert (await remote.request(method, path)).status_code == 403


@pytest.mark.parametrize("method,path", ROUTES)
async def test_every_route_refuses_everyone_when_local_execution_is_off(rt, monkeypatch, method, path):
    monkeypatch.setattr(settings, "LOCAL_EXECUTION_ENABLED", False)
    async with client_for(app_for(rt)) as client:
        assert (await client.request(method, path)).status_code == 403


@pytest.mark.parametrize("method,path", ROUTES)
def test_today_is_admin_only_like_needs_you(method, path):
    # Not in the chat scope: a paired chat-only device cannot read it.
    assert policy.required_scope(method, path) == "admin"
    assert policy.required_scope("GET", "/api/v1/needs-you") == "admin"


@pytest.mark.parametrize("method", ["POST", "PUT", "PATCH", "DELETE"])
async def test_routes_only_read(rt, method):
    async with client_for(app_for(rt)) as client:
        for _, path in ROUTES:
            assert (await client.request(method, path)).status_code == 405


async def test_nothing_running_is_an_empty_list(rt):
    async with client_for(app_for(rt)) as client:
        response = await client.get("/api/v1/today/running")
    assert response.status_code == 200 and response.json() == []


async def test_running_lists_each_working_conversation_newest_first_with_its_waiting_calls(sessions, rt, owner):
    atlas = await agent_named(sessions, owner, "Atlas")
    scout = await agent_named(sessions, owner, "Scout")
    older, older_turn, _ = await running_turn(sessions, rt, atlas, "Freight read", started=T0 - timedelta(minutes=30))
    newer, newer_turn, approvals = await running_turn(
        sessions, rt, scout, "Prospects", waiting=("Bash", "Write"), started=T0 - timedelta(minutes=5))
    plain, plain_turn, _ = await running_turn(sessions, rt, None, None, started=T0 - timedelta(hours=1))

    async with client_for(app_for(rt)) as client:
        listed = (await client.get("/api/v1/today/running")).json()

    assert [row["thread_id"] for row in listed] == [newer.id, older.id, plain.id]
    first = listed[0]
    assert (first["turn_id"], first["agent_id"], first["title"], first["kind"], first["origin"]) == (
        newer_turn.id, scout.id, "Prospects", "chat", "person")
    assert (first["room_id"], first["job_id"]) == (None, None)
    # Oldest first; two calls asked in the same instant keep a stable order.
    assert sorted(a["id"] for a in first["approvals"]) == sorted(a.id for a in approvals)
    call = next(a for a in first["approvals"] if a["tool"] == "Bash")
    assert (call["tool"], call["summary"], call["kind"], call["status"], call["input"]) == (
        "Bash", "Bash now", "command", "pending", {"command": "Bash now"})
    assert (call["tool_summary"], call["risk"], call["turn_id"]) == ("Runs a command.", "changes", newer_turn.id)
    assert "once" in call["scopes"]
    assert listed[1]["approvals"] == [] and listed[1]["agent_id"] == atlas.id
    # A plain chat has no agent; an untitled one is named after its first message.
    assert listed[2]["agent_id"] is None and listed[2]["title"] == "go"


async def test_running_leaves_out_finished_answers_answered_calls_and_other_owners(sessions, rt, owner):
    atlas = await agent_named(sessions, owner, "Atlas")
    thread, turn, approvals = await running_turn(sessions, rt, atlas, "Work", waiting=("Bash", "Write"))
    done, done_turn, _ = await running_turn(sessions, rt, atlas, "Done")
    async with sessions() as db:
        await store.finish_turn(db, done_turn.id, done_turn.owner_token, status="succeeded")
        await store.decide_approval(db, approvals[0].id, "allowed")
    # Someone else's running answer is never listed.
    async with sessions() as db:
        other = await store.create_thread(db, owner_id="someone_" + uuid4().hex, provider="claude",
                                          provider_session_id=uuid4().hex)
        other_turn = await store.start_turn(db, other.id, "go", owner_instance="t")
    try:
        async with client_for(app_for(rt)) as client:
            listed = (await client.get("/api/v1/today/running")).json()
        assert [row["thread_id"] for row in listed] == [thread.id]
        assert [a["id"] for a in listed[0]["approvals"]] == [approvals[1].id]
    finally:
        async with sessions() as db:
            await store.finish_turn(db, other_turn.id, other_turn.owner_token, status="succeeded")
            await store.delete_thread(db, other.id)


async def test_running_lists_every_answer_with_a_waiting_call_past_the_limit(sessions, rt, owner, monkeypatch):
    # A swarm: more answers run than the limit, and the oldest has waited longest for the person.
    monkeypatch.setattr(today_module, "RUNNING_LIMIT", 2)
    atlas = await agent_named(sessions, owner, "Atlas")
    oldest, _, approvals = await running_turn(
        sessions, rt, atlas, "Oldest", waiting=("Bash",), started=T0 - timedelta(hours=2))
    newer = [
        (await running_turn(sessions, rt, atlas, f"Busy {index}", started=T0 - timedelta(minutes=index)))[0]
        for index in range(3)
    ]

    async with client_for(app_for(rt)) as client:
        listed = (await client.get("/api/v1/today/running")).json()

    # The two newest that wait for nothing, then the one that waits, newest first.
    assert [row["thread_id"] for row in listed] == [newer[0].id, newer[1].id, oldest.id]
    assert [a["id"] for a in listed[-1]["approvals"]] == [approvals[0].id]


async def test_brief_lists_every_row_past_the_cards_six_with_each_rows_agent(sessions, rt, owner):
    atlas = await agent_named(sessions, owner, "Atlas")
    waiting = []
    for index in range(needs_you.CARD_ROWS + 2):
        thread, _, approvals = await running_turn(sessions, rt, atlas, f"Work {index}", waiting=("Bash",))
        waiting.append((thread.id, approvals[0].id))
    async with sessions() as db:
        routine = Routine(owner_id=owner, agent_id=atlas.id, name="Digest", prompt="x",
                          schedule_kind="interval", schedule_spec={}, next_run_at=T0)
        db.add(routine)
        await db.flush()
        db.add(RoutineRun(routine_id=routine.id, trigger="schedule", state="failed", error="boom",
                          scheduled_for=T0, finished_at=T0, created_at=T0))
        await db.commit()

    service = service_for(rt, engines=[SIGNED_OUT])
    async with client_for(app_for(rt, service)) as client:
        card = (await client.get("/api/v1/today/brief")).json()
    # The card in the chat still shows six.
    assert len((await service.read())["items"]) == needs_you.CARD_ROWS

    kinds = [item["kind"] for item in card["items"]]
    assert kinds == ["signed_out"] + ["approval"] * len(waiting) + ["routine"]
    assert card["more"] == 0
    assert {item["key"] for item in card["items"] if item["kind"] == "approval"} == {f"approval:{a}" for _, a in waiting}
    by_kind = {item["kind"]: item for item in card["items"]}
    assert by_kind["signed_out"]["agent_id"] is None
    assert by_kind["routine"]["agent_id"] == atlas.id and by_kind["routine"]["routine_id"] == routine.id
    assert all(item["agent_id"] == atlas.id for item in card["items"] if item["kind"] == "approval")
    # The rest of the card is the same shape as GET /needs-you.
    for key in ("card_id", "day", "subtitle", "time_zone", "checked_at", "sources", "empty_text"):
        assert key in card


async def test_brief_keeps_every_waiting_call_and_caps_only_the_rest(sessions, rt, owner, monkeypatch):
    # Calls come first and are never cut, so what else waits is not pushed out by them.
    monkeypatch.setattr(today_module, "BRIEF_ROWS", 2)
    atlas = await agent_named(sessions, owner, "Atlas")
    calls = [(await running_turn(sessions, rt, atlas, f"Work {i}", waiting=("Bash",)))[2][0].id for i in range(3)]
    async with sessions() as db:
        routine = Routine(owner_id=owner, agent_id=atlas.id, name="Digest", prompt="x",
                          schedule_kind="interval", schedule_spec={}, next_run_at=T0)
        db.add(routine)
        await db.flush()
        db.add(RoutineRun(routine_id=routine.id, trigger="schedule", state="failed", error="boom",
                          scheduled_for=T0, finished_at=T0, created_at=T0))
        await db.commit()

    async with client_for(app_for(rt)) as client:
        card = (await client.get("/api/v1/today/brief")).json()
    assert [item["kind"] for item in card["items"]] == ["approval"] * 3 + ["routine"]
    assert {item["key"] for item in card["items"][:3]} == {f"approval:{c}" for c in calls}
    assert card["items"][-1]["key"] == f"routine:{routine.id}" and card["more"] == 0

    # Two engines fill the cap: the routine is left out, and counted.
    second = {**SIGNED_OUT, "id": "codex", "label": "Codex"}
    async with client_for(app_for(rt, service_for(rt, engines=[SIGNED_OUT, second]))) as client:
        card = (await client.get("/api/v1/today/brief")).json()
    assert [item["kind"] for item in card["items"]] == ["signed_out", "signed_out"] + ["approval"] * 3
    assert card["more"] == 1


async def test_brief_leaves_out_what_the_page_reads_elsewhere_and_keeps_todays_events(rt, monkeypatch):
    # Overdue tasks, completions and mail sort before the calendar; they never push it out.
    monkeypatch.setattr(today_module, "BRIEF_ROWS", 2)

    def row(kind, key, **extra):
        return needs_you.Item(kind, key, key, None, None, T0, **extra)

    canned = [
        *[row("question", f"question:{i}") for i in range(3)],
        *[row("due", f"due:{i}", work_item_id=10_000 + i) for i in range(3)],
        row("routine_completed", "completed:1:2026-11-16"),
        *[row("calendar_event", f"googlecalendar:e{i}", source_id=f"e{i}") for i in range(2)],
        row("gmail_message", "gmail:m1", source_id="m1"),
    ]
    sources = {"local": "available", "calendar": "available", "gmail": "available"}

    class Canned(needs_you.NeedsYou):
        async def read(self, *, refresh=False, rows=needs_you.CARD_ROWS):
            return needs_you.build_card(canned, day="2026-11-16", now=T0, zone=needs_you.zone_of("UTC"),
                                        sources=sources, rows=rows)

    async with client_for(app_for(rt, Canned(rt, lambda: T0))) as client:
        card = (await client.get("/api/v1/today/brief")).json()
    assert [item["key"] for item in card["items"]] == [
        "question:0", "question:1", "googlecalendar:e0", "googlecalendar:e1"]
    # Only what waits counts as more; what the page does not show is not missing from it.
    assert card["more"] == 1 and card["sources"]["calendar"] == "available"


async def test_an_empty_brief_says_so(rt):
    async with client_for(app_for(rt)) as client:
        card = (await client.get("/api/v1/today/brief")).json()
    assert card["items"] == [] and card["more"] == 0 and card["empty_text"] == needs_you.EMPTY_TEXT


async def test_brief_refresh_is_passed_on(rt):
    seen = []

    class Spy(needs_you.NeedsYou):
        async def read(self, *, refresh=False, rows=needs_you.CARD_ROWS):
            seen.append((refresh, rows))
            return await super().read(refresh=refresh, rows=rows)

    spy = Spy(rt, lambda: T0, engines=lambda: _empty(), issues=lambda: _empty())
    async with client_for(app_for(rt, spy)) as client:
        await client.get("/api/v1/today/brief")
        await client.get("/api/v1/today/brief", params={"refresh": "true"})
    # Every row is read; the route applies its own cap.
    assert seen == [(False, None), (True, None)]


async def _empty():
    return []


# --- honest answers on each waiting call ---------------------------------------------------------


async def waiting_turn_in(sessions, owner, *, origin, tool="Bash", **thread):
    """A running answer started by `origin` in a conversation made with `thread`, and one waiting call."""
    async with sessions() as db:
        made = await store.create_thread(db, owner_id=owner, provider="claude", provider_session_id=uuid4().hex,
                                         title=f"{origin} {thread}", **thread)
        turn = await store.start_turn(db, made.id, "go", owner_instance="t", origin=origin)
        approval = await store.create_approval(
            db, thread_id=made.id, turn_id=turn.id, request_id=uuid4().hex, tool=tool,
            input={"command": "ls -la"}, summary="ls -la", kind="command", owner_token=turn.owner_token)
    return made, turn, approval


async def test_each_waiting_call_offers_only_the_answers_its_turn_accepts(sessions, rt, owner):
    own, _, _ = await waiting_turn_in(sessions, owner, origin="person")
    older, _, _ = await waiting_turn_in(sessions, owner, origin=None)
    routine, _, _ = await waiting_turn_in(sessions, owner, origin="routine")
    webhook, _, _ = await waiting_turn_in(sessions, owner, origin="outside")
    restricted, _, _ = await waiting_turn_in(sessions, owner, origin="restricted")
    job, _, _ = await waiting_turn_in(sessions, owner, origin="person", job_id=4242)
    room, _, _ = await waiting_turn_in(sessions, owner, origin="person", kind="room_member", room_id=4343)
    notices, _, _ = await waiting_turn_in(sessions, owner, origin="person", kind="team_notices")

    async with client_for(app_for(rt)) as client:
        listed = {row["thread_id"]: row for row in (await client.get("/api/v1/today/running")).json()}

    def scopes(thread):
        [call] = listed[thread.id]["approvals"]
        return call["scopes"]

    # A person's own chat, in a turn a person started (or one from before origins were kept).
    assert scopes(own) == ["once", "hour", "thread"] and scopes(older) == ["once", "hour", "thread"]
    # Nobody is there for a routine's, a webhook's or a restricted device's turn; a job, a room
    # and the team's notices are shared. The runtime accepts Allow once only, so only that is offered.
    for thread in (routine, webhook, restricted, job, room, notices):
        assert scopes(thread) == ["once"], thread.title
    # The rest of each call is as before.
    [call] = listed[routine.id]["approvals"]
    assert (call["tool"], call["summary"], call["kind"], call["status"]) == ("Bash", "ls -la", "command", "pending")
    assert "scoped" not in call


# --- the current step of each running answer -----------------------------------------------------


async def test_each_running_answer_says_its_latest_tool_step(sessions, rt, owner):
    atlas = await agent_named(sessions, owner, "Atlas")
    stepping, stepping_turn, _ = await running_turn(sessions, rt, atlas, "Stepping")
    named, named_turn, _ = await running_turn(sessions, rt, atlas, "Named")
    long, long_turn, _ = await running_turn(sessions, rt, atlas, "Long")
    quiet, _, _ = await running_turn(sessions, rt, atlas, "Quiet")
    async with sessions() as db:
        for turn, data in [
            (stepping_turn, {"call_id": "a", "name": "Read", "summary": "notes.txt", "input": {"file_path": "notes.txt"}}),
            (stepping_turn, {"call_id": "b", "name": "Bash", "summary": "npm test", "input": {"command": "npm test"}}),
            (named_turn, {"call_id": "c", "name": "mcp__composio__GMAIL_FETCH", "input": {}}),
            (long_turn, {"call_id": "d", "name": "Bash", "summary": "echo  one\n  two " + "x" * 300, "input": {}}),
        ]:
            await store.append_turn_event(db, turn.id, turn.owner_token, "tool.started", data)
        # A finished call and a message after the latest call leave the step as it is.
        await store.append_turn_event(db, stepping_turn.id, stepping_turn.owner_token, "tool.completed",
                                      {"call_id": "b", "ok": True, "output": "ok", "truncated": False})
        await store.append_turn_event(db, stepping_turn.id, stepping_turn.owner_token, "assistant.message",
                                      {"text": "Tests pass."})

    async with client_for(app_for(rt)) as client:
        listed = {row["thread_id"]: row for row in (await client.get("/api/v1/today/running")).json()}
    assert listed[stepping.id]["current_step"] == "npm test"
    assert listed[named.id]["current_step"] == "mcp__composio__GMAIL_FETCH"
    step = listed[long.id]["current_step"]
    assert step.startswith("echo one two xxx") and step.endswith("…") and len(step) == today_module.STEP_MAX_CHARS
    assert listed[quiet.id]["current_step"] is None


# --- done today -----------------------------------------------------------------------------------


async def finished_turn(sessions, thread_id, prompt, *, status="succeeded", at, origin="person", internal=False):
    async with sessions() as db:
        turn = await store.start_turn(db, thread_id, prompt, owner_instance="t", origin=origin, internal=internal)
    async with sessions() as db:
        assert await store.finish_turn(db, turn.id, turn.owner_token, status=status, result="ok")
        await db.execute(update(Turn).where(Turn.id == turn.id).values(finished_at=at))
        await db.commit()
    return turn


async def test_summary_counts_what_was_done_since_the_start_of_the_day(sessions, rt, owner):
    from app.services import work_planner
    from app.services.cache_keep_warm import PING_TEXT

    now = datetime.now(UTC)
    since = now - timedelta(hours=3)
    before = since - timedelta(minutes=1)
    atlas = await agent_named(sessions, owner, "Atlas")
    thread = await rt.create_thread(agent_id=atlas.id, title="Work")
    await finished_turn(sessions, thread.id, "one", at=now - timedelta(hours=1))
    await finished_turn(sessions, thread.id, "two", at=since)  # the start itself counts
    await finished_turn(sessions, thread.id, "yesterday", at=before)
    await finished_turn(sessions, thread.id, "broke", status="failed", at=now)
    await finished_turn(sessions, thread.id, "stopped", status="cancelled", at=now)
    # Keep-alive pings, marked or from before the mark, are not work.
    await finished_turn(sessions, thread.id, PING_TEXT, at=now, origin="restricted", internal=True)
    await finished_turn(sessions, thread.id, PING_TEXT, at=now, origin="restricted")
    running = await rt.create_thread(title="Running")
    async with sessions() as db:
        await store.start_turn(db, running.id, "still going", owner_instance="t", origin="person")
    # Someone else's answers are not counted.
    async with sessions() as db:
        other = await store.create_thread(db, owner_id="someone_" + uuid4().hex, provider="claude",
                                          provider_session_id=uuid4().hex)
    try:
        await finished_turn(sessions, other.id, "theirs", at=now)

        async with sessions() as db:
            board = await work_planner.default_board(db, owner)
        async with sessions() as db:
            columns = {c.key: c.id for c in (await db.execute(
                select(WorkColumn).where(WorkColumn.board_id == board.id))).scalars()}
            tasks = []
            for title, column, completed in [("done today", "done", now - timedelta(minutes=5)),
                                             ("done before", "done", before), ("open", "doing", None)]:
                task = WorkItem(owner_id=owner, board_id=board.id, column_id=columns[column], title=title,
                                position=len(tasks), completed_at=completed)
                db.add(task)
                tasks.append(task)
            digest = Routine(owner_id=owner, agent_id=atlas.id, name="Digest", prompt="x",
                             schedule_kind="interval", schedule_spec={}, next_run_at=now)
            hand_off = Routine(owner_id=owner, agent_id=atlas.id, name="Task run", prompt="x",
                               schedule_kind="manual", schedule_spec={}, next_run_at=None)
            db.add_all([digest, hand_off])
            await db.flush()
            db.add_all([
                RoutineRun(routine_id=digest.id, trigger="schedule", state="completed", finished_at=now, created_at=now),
                RoutineRun(routine_id=digest.id, trigger="manual", state="completed", finished_at=since, created_at=since),
                RoutineRun(routine_id=digest.id, trigger="schedule", state="completed", finished_at=before, created_at=before),
                RoutineRun(routine_id=digest.id, trigger="schedule", state="failed", finished_at=now, created_at=now),
                RoutineRun(routine_id=digest.id, trigger="schedule", state="running", created_at=now),
                # A task's own run is the task's, counted once under tasks.
                RoutineRun(routine_id=hand_off.id, trigger="manual", state="completed", finished_at=now, created_at=now),
                WorkItemRun(owner_id=owner, work_item_id=tasks[0].id, routine_id=hand_off.id,
                            idempotency_key=uuid4().hex, attempt=1),
            ])
            await db.commit()

        async with client_for(app_for(rt)) as client:
            response = await client.get("/api/v1/today/summary", params={"since": since.isoformat()})
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["done_today"] == {"turns": 2, "routine_runs": 2, "tasks": 1}
        assert datetime.fromisoformat(body["since"].replace("Z", "+00:00")) == since
        assert set(body) == {"done_today", "since"}
    finally:
        async with sessions() as db:
            await store.delete_thread(db, other.id)


async def test_summary_reads_a_time_without_a_zone_as_utc_and_an_empty_day_as_zeros(rt):
    start = (datetime.now(UTC) - timedelta(hours=2)).replace(microsecond=0)
    async with client_for(app_for(rt)) as client:
        naive = await client.get("/api/v1/today/summary", params={"since": start.replace(tzinfo=None).isoformat()})
        zoned = await client.get("/api/v1/today/summary", params={"since": start.astimezone(
            timezone(timedelta(hours=-8))).isoformat()})
    assert naive.status_code == 200 and zoned.status_code == 200
    assert naive.json() == zoned.json()
    assert naive.json()["done_today"] == {"turns": 0, "routine_runs": 0, "tasks": 0}
    assert datetime.fromisoformat(naive.json()["since"].replace("Z", "+00:00")) == start


async def test_summary_needs_a_start_within_the_last_week(rt):
    async with client_for(app_for(rt)) as client:
        assert (await client.get("/api/v1/today/summary")).status_code == 422
        assert (await client.get("/api/v1/today/summary", params={"since": "yesterday"})).status_code == 422
        old = datetime.now(UTC) - timedelta(days=today_module.SUMMARY_MAX_DAYS, minutes=1)
        response = await client.get("/api/v1/today/summary", params={"since": old.isoformat()})
    assert response.status_code == 422 and response.json()["detail"]["error_code"] == "since_too_old"
