"""The app's agent-editable look: theme colours, the sidebar, and agent-made pages.

One JSON document per owner, saved as a new `ui_revision` row on every change, so
every change can be undone (restore writes a new row with an older document).

    {
      "theme": {"light": {"accent": "#2563eb"}, "dark": {...}},
      "nav": {"order": ["agents", "page:sales"], "hidden": ["routines"], "labels": {"agents": "Team"}},
      "pages": [{"id": "sales", "title": "Sales", "in_nav": true, "html": "<!doctype html>..."}]
    }

What an agent can change is deliberately narrow, so a change can never lock the
person out or hide a warning:

- Colours: only the surface, text and accent tokens in THEME_TOKENS, only as hex, and
  a change that makes text unreadable (under 4.5:1, the same bar as
  frontend/scripts/check-contrast.mjs) is refused. The status colours (success,
  warning, danger, running) that approval cards and errors use are not editable.
- Sidebar: reorder, rename and hide the built-in pages, except Settings, which always
  stays visible (it is where every change is undone).
- Pages: HTML the frontend shows only inside a sandboxed iframe with an opaque origin
  (frontend/app/custom/), so a page cannot read the app's cookies, call its API or
  navigate the app. It can run its own scripts and load public resources.
"""
from __future__ import annotations

import copy
import re

from sqlalchemy import delete, select

from app.core.logging import get_logger
from app.db.models import UiRevision

logger = get_logger(__name__)

KEEP = 100
MAX_PAGES = 20
MAX_PAGE_HTML = 300_000
MAX_TITLE = 40
MAX_LABEL = 30
MAX_SUMMARY = 200

NAV_KEYS = ("today", "agents", "tasks", "results", "routines", "apps", "computers", "settings")
ALWAYS_SHOWN = frozenset({"settings"})
MODES = ("light", "dark")

# The tokens an agent may set, with the app's own values (frontend/app/globals.css) for the
# contrast check. Keep in step with globals.css. accent-2 is the brand gradient's second stop.
THEME_DEFAULTS = {
    "light": {
        "bg-app": "#eef1f5", "bg-surface": "#ffffff", "bg-raised": "#ffffff", "bg-inset": "#f3f6f9",
        "bg-hover": "#e3e7ed", "line-strong": "#d2d7de", "ink": "#0e1116", "ink-muted": "#494f57",
        "ink-faint": "#575d65", "accent": "#5e41f5", "accent-2": "#7126e0", "accent-fg": "#ffffff",
        "accent-text": "#5136cf", "accent-bg": "#e1dfff", "focus": "#5e41f5", "bubble-user": "#eaecf5",
        "code-bg": "#f3f6f9",
    },
    "dark": {
        "bg-app": "#0c0d10", "bg-surface": "#131519", "bg-raised": "#191b1f", "bg-inset": "#1c1e23",
        "bg-hover": "#23262b", "line-strong": "#353a40", "ink": "#f1f2f5", "ink-muted": "#afb5bd",
        "ink-faint": "#989da6", "accent": "#684ff9", "accent-2": "#7734e1", "accent-fg": "#ffffff",
        "accent-text": "#998df9", "accent-bg": "#25234a", "focus": "#998df9", "bubble-user": "#22242c",
        "code-bg": "#212428",
    },
}
THEME_TOKENS = tuple(THEME_DEFAULTS["light"])

# (text token, background token): each pair must stay readable after a change.
CONTRAST_PAIRS = (
    ("ink", "bg-surface"), ("ink", "bg-app"), ("ink", "bg-raised"), ("ink", "bg-inset"),
    ("ink", "bubble-user"), ("ink", "code-bg"),
    ("ink-muted", "bg-surface"), ("ink-muted", "bg-app"),
    ("accent-fg", "accent"), ("accent-text", "bg-surface"), ("accent-text", "accent-bg"),
    ("accent-fg", "accent-2"),
)
MIN_CONTRAST = 4.5

_HEX = re.compile(r"^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$")
_PAGE_ID = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$")


class UiConfigError(ValueError):
    """A change that is not allowed; the message is shown to the agent or person as is."""


def empty() -> dict:
    return {"theme": {"light": {}, "dark": {}}, "nav": {"order": [], "hidden": [], "labels": {}}, "pages": []}


# -- colours ---------------------------------------------------------------------------


def _rgb(value: str) -> tuple[float, float, float]:
    value = value.lstrip("#")
    if len(value) == 3:
        value = "".join(c * 2 for c in value)
    return tuple(int(value[i:i + 2], 16) / 255 for i in (0, 2, 4))  # type: ignore[return-value]


def _luminance(value: str) -> float:
    def channel(c: float) -> float:
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (channel(c) for c in _rgb(value))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a: str, b: str) -> float:
    la, lb = sorted((_luminance(a), _luminance(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def _effective(mode: str, overrides: dict) -> dict:
    """The colours a mode shows: the defaults with the overrides on top. An accent set without its
    own accent-2 is also the gradient's second stop (frontend lib/ui-config.ts themeCss does the
    same), so the gradient goes flat in that accent and its text is checked on that colour."""
    values = {**THEME_DEFAULTS[mode], **overrides}
    if "accent" in overrides and "accent-2" not in overrides:
        values["accent-2"] = values["accent"]
    return values


def _failing_pair(mode: str, overrides: dict) -> tuple[str, str, dict, float] | None:
    """The first pair that is too faint in this mode, with the colours it was checked on."""
    values = _effective(mode, overrides)
    for text, background in CONTRAST_PAIRS:
        ratio = contrast(values[text], values[background])
        if ratio < MIN_CONTRAST:
            return text, background, values, ratio
    return None


def _check_theme(theme: dict) -> None:
    for mode in MODES:
        failing = _failing_pair(mode, theme.get(mode, {}))
        if failing is None:
            continue
        text, background, values, ratio = failing
        raise UiConfigError(
            f"In {mode} mode, {text} ({values[text]}) on {background} ({values[background]}) has a "
            f"contrast of {ratio:.1f}:1; text must stay at {MIN_CONTRAST}:1 or more to be readable. "
            "Pick a darker or lighter colour, or change both together."
        )


def _repair_theme(theme: dict) -> list[str]:
    """Drops, in place, the saved overrides that the app's own colours have since made too faint.

    A look is checked when it is saved, against the defaults of that day. When the defaults change
    (the redesign's dimmer dark accent text, say), an override that passed then can fail now. Reading
    must never fail on that, or every screen and every ui tool would break until someone reset the
    look: the override that no longer holds is left out instead (its partner keeps the default).
    Returns the dropped ones as "mode token"."""
    dropped: list[str] = []
    for mode in MODES:
        overrides = theme.get(mode) or {}
        while (failing := _failing_pair(mode, overrides)) is not None:
            text, background, _, _ = failing
            # accent-2 follows the accent when it is not set itself, so its pair blames the accent.
            culprits = [t for t in (text, background) if t in overrides]
            if not culprits and "accent-2" in (text, background) and "accent" in overrides:
                culprits = ["accent"]
            if not culprits:  # the defaults themselves fail: nothing saved can be blamed
                break
            for token in culprits:
                overrides.pop(token, None)
                dropped.append(f"{mode} {token}")
    return dropped


# -- validation ------------------------------------------------------------------------


def _text(value, limit: int, what: str) -> str:
    if not isinstance(value, str):
        raise UiConfigError(f"{what} must be text.")
    value = " ".join(value.split())
    if not value:
        raise UiConfigError(f"{what} cannot be empty.")
    if len(value) > limit:
        raise UiConfigError(f"{what} is longer than {limit} characters.")
    return value


def normalize(config, *, check_contrast: bool = True) -> dict:
    """A complete, checked config. Raises UiConfigError with a plain reason.

    check_contrast=False skips the readability check (and only that): load() uses it for a version
    that was checked when it was saved."""
    if not isinstance(config, dict):
        raise UiConfigError("The UI config must be an object.")
    out = empty()
    theme = config.get("theme") or {}
    if not isinstance(theme, dict) or set(theme) - set(MODES):
        raise UiConfigError("theme has a light and a dark part only.")
    for mode in MODES:
        values = theme.get(mode) or {}
        if not isinstance(values, dict):
            raise UiConfigError(f"theme.{mode} must map token names to colours.")
        for token, colour in values.items():
            if token not in THEME_TOKENS:
                raise UiConfigError(
                    f"{token!r} is not a colour you can change. You can change: {', '.join(THEME_TOKENS)}. "
                    "Status colours (success, warning, danger, running) stay fixed so warnings always look like warnings."
                )
            if not isinstance(colour, str) or not _HEX.match(colour):
                raise UiConfigError(f"{token} must be a hex colour like #2563eb.")
            out["theme"][mode][token] = colour.lower()
    if check_contrast:
        _check_theme(out["theme"])

    pages_in = config.get("pages") or []
    if not isinstance(pages_in, list):
        raise UiConfigError("pages must be a list.")
    if len(pages_in) > MAX_PAGES:
        raise UiConfigError(f"There can be at most {MAX_PAGES} custom pages; delete one first.")
    seen = set()
    for page in pages_in:
        if not isinstance(page, dict):
            raise UiConfigError("Each page must be an object.")
        page_id = page.get("id")
        if not isinstance(page_id, str) or not _PAGE_ID.match(page_id):
            raise UiConfigError("A page id is 1 to 40 lowercase letters, digits and dashes, like sales-dashboard.")
        if page_id in seen:
            raise UiConfigError(f"Two pages have the id {page_id}.")
        seen.add(page_id)
        html = page.get("html")
        if not isinstance(html, str) or not html.strip():
            raise UiConfigError(f"Page {page_id} has no HTML.")
        if len(html) > MAX_PAGE_HTML:
            raise UiConfigError(f"Page {page_id} is larger than {MAX_PAGE_HTML:,} characters.")
        out["pages"].append({
            "id": page_id,
            "title": _text(page.get("title"), MAX_TITLE, f"Page {page_id}'s title"),
            "in_nav": bool(page.get("in_nav", True)),
            "html": html,
        })

    nav = config.get("nav") or {}
    if not isinstance(nav, dict) or set(nav) - {"order", "hidden", "labels"}:
        raise UiConfigError("nav has order, hidden and labels only.")
    known = set(NAV_KEYS) | {f"page:{p}" for p in seen}
    order = nav.get("order") or []
    if not isinstance(order, list) or any(not isinstance(k, str) for k in order):
        raise UiConfigError("nav.order is a list of page keys.")
    unknown = [k for k in order if k not in known]
    if unknown:
        raise UiConfigError(
            f"Unknown sidebar entries: {', '.join(unknown)}. Built-in pages are {', '.join(NAV_KEYS)}; "
            "a custom page is page:<id>."
        )
    out["nav"]["order"] = list(dict.fromkeys(order))
    hidden = nav.get("hidden") or []
    if not isinstance(hidden, list) or any(k not in NAV_KEYS for k in hidden):
        raise UiConfigError(f"nav.hidden lists built-in pages only: {', '.join(NAV_KEYS)}. "
                            "To take a custom page out of the sidebar, set its in_nav to false.")
    if ALWAYS_SHOWN & set(hidden):
        raise UiConfigError("Settings always stays in the sidebar: it is where changes are undone.")
    out["nav"]["hidden"] = sorted(set(hidden), key=NAV_KEYS.index)
    labels = nav.get("labels") or {}
    if not isinstance(labels, dict) or any(k not in NAV_KEYS for k in labels):
        raise UiConfigError(f"nav.labels renames built-in pages only: {', '.join(NAV_KEYS)}.")
    out["nav"]["labels"] = {k: _text(v, MAX_LABEL, f"The label for {k}") for k, v in labels.items()}
    return out


def public(config: dict) -> dict:
    """What every signed-in screen reads: the config without page HTML (fetched per page)."""
    out = copy.deepcopy(config)
    out["pages"] = [{k: v for k, v in p.items() if k != "html"} for p in config.get("pages", [])]
    return out


# -- changes an agent asks for ---------------------------------------------------------


def set_theme(config: dict, mode: str, tokens: dict) -> tuple[dict, str]:
    if mode not in (*MODES, "both"):
        raise UiConfigError("mode is light, dark or both.")
    if not isinstance(tokens, dict) or not tokens:
        raise UiConfigError("tokens maps one or more colour names to hex colours (or null to go back to the default).")
    new = copy.deepcopy(config)
    for target in (MODES if mode == "both" else (mode,)):
        for token, colour in tokens.items():
            if colour is None:
                new["theme"][target].pop(token, None)
            else:
                new["theme"][target][token] = colour
    changed = ", ".join(f"{t} {'reset' if c is None else c}" for t, c in tokens.items())
    return new, f"Colours ({mode}): {changed}"


def set_nav(config: dict, *, order=None, hidden=None, labels=None) -> tuple[dict, str]:
    new = copy.deepcopy(config)
    parts = []
    if order is not None:
        new["nav"]["order"] = order
        parts.append("order")
    if hidden is not None:
        new["nav"]["hidden"] = hidden
        parts.append("hidden pages")
    if labels is not None:
        new["nav"]["labels"] = labels
        parts.append("labels")
    if not parts:
        raise UiConfigError("Give at least one of order, hidden or labels.")
    return new, "Sidebar: " + ", ".join(parts)


def save_page(config: dict, page_id, title, html, in_nav=True) -> tuple[dict, str]:
    new = copy.deepcopy(config)
    page = {"id": page_id, "title": title, "html": html, "in_nav": in_nav}
    for i, existing in enumerate(new["pages"]):
        if existing["id"] == page_id:
            new["pages"][i] = page
            return new, f"Page updated: {title}"
    new["pages"].append(page)
    return new, f"Page added: {title}"


def delete_page(config: dict, page_id) -> tuple[dict, str]:
    new = copy.deepcopy(config)
    page = next((p for p in new["pages"] if p["id"] == page_id), None)
    if page is None:
        raise UiConfigError(f"There is no page {page_id}.")
    new["pages"].remove(page)
    new["nav"]["order"] = [k for k in new["nav"]["order"] if k != f"page:{page_id}"]
    return new, f"Page deleted: {page['title']}"


# -- storage ---------------------------------------------------------------------------


async def latest(db, owner_id: str) -> UiRevision | None:
    return await db.scalar(
        select(UiRevision).where(UiRevision.owner_id == owner_id).order_by(UiRevision.id.desc()).limit(1)
    )


def load(config, *, owner_id: str | None = None, revision_id: int | None = None) -> dict:
    """A saved version as the app shows it. Its readability was checked when it was saved; colours
    the app's own defaults have since made too faint are left out (logged), never an error, so a
    look saved before a change of defaults still reads, and an agent can still change it."""
    out = normalize(config, check_contrast=False)
    dropped = _repair_theme(out["theme"])
    if dropped:
        logger.info("ui_config_overrides_dropped", owner_id=owner_id, revision_id=revision_id, dropped=dropped)
    return out


async def current(db, owner_id: str) -> tuple[dict, int | None]:
    row = await latest(db, owner_id)
    if row is None:
        return empty(), None
    return load(row.config, owner_id=owner_id, revision_id=row.id), row.id


async def save(db, owner_id: str, config: dict, *, summary: str, source: str, actor: str,
               agent_id: int | None = None, restored_from: int | None = None) -> UiRevision:
    """Checks and saves a new version (the caller commits). Raises UiConfigError."""
    row = UiRevision(
        owner_id=owner_id, config=normalize(config), summary=summary[:MAX_SUMMARY], source=source,
        actor=actor[:80], agent_id=agent_id, restored_from=restored_from,
    )
    db.add(row)
    await db.flush()
    keep = list((await db.execute(
        select(UiRevision.id).where(UiRevision.owner_id == owner_id).order_by(UiRevision.id.desc()).limit(KEEP)
    )).scalars())
    if len(keep) == KEEP:
        await db.execute(delete(UiRevision).where(UiRevision.owner_id == owner_id, UiRevision.id < keep[-1]))
    return row


async def history(db, owner_id: str, limit: int = 30) -> list[UiRevision]:
    return list((await db.execute(
        select(UiRevision).where(UiRevision.owner_id == owner_id).order_by(UiRevision.id.desc()).limit(limit)
    )).scalars())


async def restore(db, owner_id: str, revision_id: int | None, *, source: str, actor: str,
                  agent_id: int | None = None) -> UiRevision:
    """Brings back an earlier version as a new one. With no id: the version before the latest
    (undo the last change); with 0: the app's default look."""
    if revision_id == 0:
        return await save(db, owner_id, empty(), summary="Back to the default look", source=source,
                          actor=actor, agent_id=agent_id)
    if revision_id is None:
        rows = await history(db, owner_id, limit=2)
        if not rows:
            raise UiConfigError("Nothing has been changed yet, so there is nothing to undo.")
        if len(rows) == 1:
            return await save(db, owner_id, empty(), summary=f"Undid: {rows[0].summary}", source=source,
                              actor=actor, agent_id=agent_id, restored_from=0)
        target, summary = rows[1], f"Undid: {rows[0].summary}"
    else:
        target = await db.scalar(
            select(UiRevision).where(UiRevision.owner_id == owner_id, UiRevision.id == revision_id)
        )
        if target is None:
            raise UiConfigError(f"There is no saved version {revision_id}.")
        summary = f"Went back to version {target.id}: {target.summary}"
    # An older version is brought back as the app can show it today (see load()).
    config = load(target.config, owner_id=owner_id, revision_id=target.id)
    return await save(db, owner_id, config, summary=summary, source=source, actor=actor,
                      agent_id=agent_id, restored_from=target.id)


def revision_out(row: UiRevision) -> dict:
    """One version for the history list. `theme` is that version's colour overrides per mode
    (token -> hex; empty where it kept the app's own colours), so a list can show its swatches."""
    config = row.config or {}
    theme = config.get("theme") if isinstance(config.get("theme"), dict) else {}
    return {
        "id": row.id, "summary": row.summary, "source": row.source, "actor": row.actor,
        "agent_id": row.agent_id, "restored_from": row.restored_from,
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "pages": len(config.get("pages", [])),
        "theme": {mode: dict(theme.get(mode) or {}) for mode in MODES},
    }
