from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, computed_field, field_validator, model_validator

from app.schemas.computer import ComputerSummary
from app.services import approval_scopes

ApprovalScope = Literal["once", "hour", "thread"]
ToolRisk = Literal["read_only", "changes", "destructive"]


class ThreadCreateRequest(BaseModel):
    # An engine id from GET /api/v1/engines; an unknown one is a 422.
    provider: str = Field(default="claude", min_length=1, max_length=64)
    # What the person asked for; omitted means the engine's default. Checked
    # against the engine (422 `unknown_model`).
    model: str | None = Field(default=None, max_length=200)
    # The conversation's own reasoning effort. Omitted or null: a conversation
    # with an agent follows the agent's effort (read at every turn, so later
    # edits of the agent reach it) when it runs on the agent's engine and model,
    # otherwise the model's default. The agent's own effort sent here also
    # means "follow the agent".
    effort: str | None = Field(default=None, max_length=64)
    # Omitted: set from the first prompt.
    title: str | None = Field(default=None, max_length=200)
    # Start the conversation from a named agent: its workspace (or its own
    # folder under the default root) is pinned, and each message uses its
    # current instructions and approval mode. The provider defaults to the
    # agent's engine; an explicit provider overrides it for this conversation.
    agent_id: int | None = None


class ThreadUpdateRequest(BaseModel):
    """Rename, archive and/or change the model or reasoning effort. Send at least one field.
    `model` takes an explicit null to follow the agent's model (on the same
    engine), otherwise the engine default. The engine stays the one the
    conversation started on. `effort` sets the conversation's own reasoning
    effort, which wins over the agent's; an explicit null removes it, so the
    conversation follows its agent's effort again (when it runs on the agent's
    engine and model), otherwise the model's default."""

    title: str | None = Field(default=None, max_length=200)
    archived: bool | None = None
    model: str | None = Field(default=None, max_length=200)
    effort: str | None = Field(default=None, max_length=64)

    @field_validator("title")
    @classmethod
    def _title_not_blank(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise ValueError("title must not be blank")
        return value

    @model_validator(mode="after")
    def _something_to_change(self):
        if self.title is None and self.archived is None and "model" not in self.model_fields_set and "effort" not in self.model_fields_set:
            raise ValueError("send a title, archived, model, effort, or several")
        return self


class ThreadResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str | None
    provider: str
    model: str | None
    # The conversation's own reasoning effort; null when it follows its agent's
    # (or uses the model's default).
    effort: str | None = None
    workspace_path: str | None = None
    # The agent this conversation was started from; null if none, or if it
    # was deleted.
    agent_id: int | None = None
    # The computer this conversation's turns run their tools in (its agent's),
    # or null when they run on this machine.
    kind: str = "chat"
    room_id: int | None = None
    job_id: int | None = None
    # The conversation this one was branched from, if any.
    branched_from_thread_id: int | None = None
    computer: ComputerSummary | None = None
    # new | active | broken | none. `broken` means a resume failed and the
    # session must be reset before the thread can take another message.
    session_state: str
    # The seq of the thread's newest stored event.
    last_seq: int
    archived_at: datetime | None
    created_at: datetime
    updated_at: datetime
    # The newest turn (cache keep-alive pings skipped), when there is one; null otherwise and
    # wherever a route does not fill them. `last_preview` is its answer, else its prompt, as one
    # plain line of at most 120 characters. `last_turn_status` is the turn's stored status
    # (running | succeeded | failed | cancelled | interrupted). `last_turn_at` is when it finished,
    # else when it started.
    last_preview: str | None = None
    last_turn_status: str | None = None
    last_turn_at: datetime | None = None


class TurnResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    seq: int
    prompt_text: str
    # running | succeeded | failed | cancelled | interrupted
    status: str
    # Machine-readable cause, for example session_resume_failed, timeout.
    error_code: str | None
    error: str | None
    result: str | None
    model: str | None
    usage: dict | None
    # Who started it: person, routine, outside, peer; null for older turns.
    origin: str | None = None
    # The member who sent it, when one did; null for older turns, routines and the owner's own
    # sessions from before people existed.
    person_id: int | None = None
    person_label: str | None = None
    started_at: datetime
    finished_at: datetime | None


class ThreadDetailResponse(ThreadResponse):
    turns: list[TurnResponse]
    # The turn that is running now, if any.
    active_turn_id: int | None = None


class TurnCreateRequest(BaseModel):
    prompt_text: str = Field(min_length=1, max_length=100_000)
    # Ids from POST /threads/{id}/attachments (docs/EVERYDAY.md), at most 8.
    attachment_ids: list[str] = Field(default_factory=list, max_length=8)
    # Names of the agent's saved skills the person chose for this message
    # (docs/SKILLS.md), at most 3. Never applied unless named here.
    skills: list[str] = Field(default_factory=list, max_length=3)

    @field_validator("prompt_text")
    @classmethod
    def _not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("prompt_text must not be blank")
        return value


class ThreadBranchRequest(BaseModel):
    """Branch from one past message: `turn_id` is the turn whose message is
    being edited, `prompt_text` the edited message to send in the new branch."""

    turn_id: int
    prompt_text: str = Field(min_length=1, max_length=100_000)

    @field_validator("prompt_text")
    @classmethod
    def _not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("prompt_text must not be blank")
        return value


class TurnSteerRequest(BaseModel):
    text: str = Field(min_length=1, max_length=100_000)

    @field_validator("text")
    @classmethod
    def _not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("text must not be blank")
        return value


class TurnSteerResponse(BaseModel):
    status: Literal["steered"] = "steered"
    turn_id: int


class EventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    seq: int
    type: str
    turn_id: int | None
    data: dict
    created_at: datetime


class EventsPageResponse(BaseModel):
    events: list[EventResponse]
    # Pass this as `after` to read on.
    next_after: int
    has_more: bool


class ApprovalResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    # The conversation it waits in: a room or team card answers it through
    # POST /threads/{thread_id}/approvals/{id}.
    thread_id: int
    turn_id: int
    # The provider's own tool name, the exact input the call will run with, and
    # a one-line label.
    tool: str
    input: dict
    summary: str | None
    # command | file_write | file_read | network | other: for rendering.
    kind: str | None
    # pending | allowed | denied | expired | cancelled
    status: str
    created_at: datetime
    decided_at: datetime | None
    # The member who answered it, when one did.
    decided_by_label: str | None = None
    # What the tool does, in one plain sentence (from an MCP tool's description, or the app's own
    # words for a built-in tool), and how much it can change; null when not known.
    tool_summary: str | None = None
    risk: ToolRisk | None = None
    # False for an approval in a shared conversation (a room member's, a team job's): its card
    # offers `once` only (approval_scopes.shared_thread). Set by the route; never sent.
    scoped: bool = Field(default=True, exclude=True)

    @computed_field
    @property
    def scopes(self) -> list[ApprovalScope]:
        """The answers the card may offer: always `once`; `hour` and `thread` when a scoped
        allow can be saved for this call (services/approval_scopes.py)."""
        return approval_scopes.scopes_for(self.tool, self.input, self.kind, scoped=self.scoped)

    @classmethod
    def shared(cls, approval) -> "ApprovalResponse":
        """An approval in a shared conversation: its card offers `once` only."""
        return cls.model_validate(approval).model_copy(update={"scoped": False})


class StopResponse(BaseModel):
    # The turn was told to stop; its end (`turn.cancelled`) arrives as an event.
    status: Literal["stopping"] = "stopping"
    turn_id: int


class ApprovalAnswerRequest(BaseModel):
    decision: Literal["allow", "deny"]
    # With an allow on a Bash call: also always allow this exact command from
    # now on (see /api/v1/approval-rules). Ignored for a deny or other tools.
    remember: bool = False
    # With an allow, how far it reaches: `once` this call only; `hour` this tool in this
    # conversation for the next 60 minutes; `thread` this tool in this conversation from now on.
    # A shell or command tool is tied to this exact command, never to the tool. Ignored for a deny.
    scope: ApprovalScope = "once"


class ApprovalAnswerResponse(BaseModel):
    status: Literal["recorded"] = "recorded"
    decision: Literal["allow", "deny"]
    # With `remember`: the saved rule (DELETE /api/v1/approval-rules/{id}
    # undoes it), or null with `remember_error` saying why it was allowed this
    # once only (a credential, the safety floor, no folder, ...).
    rule_id: int | None = None
    remember_error: str | None = None
    # With an `hour` or `thread` scope: the saved allow (DELETE /api/v1/approval-rules/{id} takes
    # it back) and, for an hour, when it ends; or `scope_error` saying why the call was allowed
    # this once only (the safety floor, a credential, a tool that is only ever allowed once, ...).
    scope_rule_id: int | None = None
    scope_expires_at: datetime | None = None
    scope_error: str | None = None


class AllowAllRequest(BaseModel):
    # The approvals the card counted ("Allow all 2"): only these are allowed, never one that
    # arrived after the card was drawn.
    approval_ids: list[str] = Field(max_length=500)


class AllowAllResponse(BaseModel):
    # Allowed once each; held for their own card (the safety floor, a credential, a connected
    # app or a screen tool). An approval answered meanwhile counts as neither.
    allowed: int
    skipped: int
