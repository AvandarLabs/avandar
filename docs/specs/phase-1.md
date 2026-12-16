# Phase 1: the agent becomes the default, everywhere

Status: approved by Pablo on 2026-11-08 (D34). Each sub-project below gets
its own spec, plan, and implementation, in order. This page holds what they
share: the rules that came out of speccing Phase 1, the split, and what was
added to Avandar's Linear roadmap.

## Why Phase 1 changed

The original Phase 1 had four items: dashboards in the agent, "Try
again", a browser test, and the agent on by default for Data Explorer
questions. While speccing the first item, Pablo widened it: the agent is no
longer tied to a page. Any action works from any page, users can attach
context with `@` mentions and a context picker, results show in the chat,
and the chat holds several sessions with an archive. That pulls the general host
into Phase 1 and adds work the original plan did not have.

## Rules

These hold for every sub-project and for every later phase.

| # | Rule |
|---|---|
| R1 | **The agent is not page-specific.** Every action it has works from every page. The page decides only what "this" means. |
| R2 | **The current page is always in context.** Each turn tells the agent what is on screen (app, open dataset, dashboard and its visible tiles, explorer query, map, case type, case), so "this page", "this dataset", and "this chart" resolve. |
| R3 | **The agent never changes the user's page.** Results show in the chat, as gadget links (inline chips) or gadget embeds (cards with a live body). The Data Explorer keeps showing its own results in the explorer, because that is the page the user is on. |
| R4 | **Every AI entry point opens a new session in the AI chat panel.** A button or text box anywhere in the app that starts AI work (the case manager's "add new case", a future dataset question box in the data catalog) sends the request to the main chat panel as a new session, so the user's current session is never lost. All AI work happens in one place; entry points can live wherever they are easiest to find. |

## Sub-projects

| # | Sub-project | What ships | Spec |
|---|---|---|---|
| 1A | **Page-agnostic agent** | The agent answers on every page through a general host. The current page travels in each turn. Results outside the Data Explorer render in the chat as gadget embeds and links. | [phase-1a.md](../archive/phase-1a.md) |
| 1B | **Attachable context** | `@` mentions of dashboards, tiles, datasets, maps, and case types in the chat composer (reusing the comment composer's mention menu and `rpc_gadgets__search`), and a context tray that pins up to five of them for the whole chat. The model sees each gadget's metadata, never rows. | [phase-1b.md](../archive/phase-1b.md) |
| 1C | **Multiple chats and an archive** | Several open sessions shown as tabs at the top of the chat panel (three visible, further open sessions in an overflow list, closed sessions in a separate archive), stored in the browser for now. The wide drawer belongs to the panel. Entry points open new sessions (R4). **New case type** adds a session that still uses today's case-manager chat. Sessions get titles from Claude Haiku 5.5, from the offline model when offline, or a placeholder that is renamed when a later reply succeeds. | [phase-1c.md](../archive/phase-1c.md) |
| 1D | **Dashboard actions from anywhere** | `add_dashboard_block` on the current, mentioned, or asked-for dashboard, with dashboard eval questions graded against today's chat first. Online and offline (D44). Built (2026-11-17), every eval bar met, the offline 45 at 30/45 with the page block the app sends ([eval](../ai-agent/eval.md#phase-1d)). | [phase-1d.md](../archive/phase-1d.md) |
| 1E | **"Try again" and parity** | Regenerating the agent's latest answer reruns it with the first attempt kept in the agent's history and a line saying the user wants a different answer. Regenerating an earlier answer starts the agent over from the thread, so its history matches what the user sees. The agent's `ask_user` and value cards get today's audit log and bias check, and the agent logs today's chat analytics events (D40, D45). | [phase-1e.md](../archive/phase-1e.md) |
| 1F | **Browser test, then on by default** | One Playwright spec of the whole agent flow, the agent as the default, and the switch removed after a week on the demo without regressions. | To write |

Until 1C, the case manager's chat keeps running on today's `chat` function
as it does now. After 1C it opens as a new session in the main panel, still
answered by today's case-manager chat until Phase 3.5 moves case management
into the agent.

## Added to Avandar's Linear roadmap

- **Chat history in the database** (future work): 1C keeps sessions and the
  archive in the browser only; real persisted history of every chat comes
  later.
- **Chat session limits** for free and basic accounts, alongside metering
  (F1 to F3).
