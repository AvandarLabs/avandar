# Chat session isolation, hosted consent persistence, and agent turn cancellation

<small>Prepared December 18, 2026</small>

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>114</td><td>Insertions (+)</td><td>9,041</td></tr>
> <tr><td>Added</td><td>31</td><td>Deletions (-)</td><td>1,204</td></tr>
> <tr><td>Deleted</td><td>0</td><td>Net change</td><td>+7,837</td></tr>
> </table>

</small>

## 1. Purpose

Ask Avandar previously reused one in-memory chat runtime across every chat tab, workspace, and signed-in user. Switching chat tabs, starting a new chat, or switching accounts while a reply was still running could leave the outgoing data agent<sup>G7</sup>, in-browser SQL queries, privacy consent modals, or offline fallback<sup>G15</sup> prompts running in the background. It could also drop or misattribute in-flight cloud-model consent decisions, let late replies write query result cards, dashboard cards, or saved thread records into the wrong chat session, and reuse the previous user's cached consent signing key after an account switch in the same workspace so valid approvals failed server verification. Navigating to another page mid-reply also made an active turn look finished, **Regenerate with the error** and pending clarification<sup>G5</sup> cards could start overlapping turns, and sending two first messages at once in the same chat could create competing data agents.

The implementation has three parts.

- Gives each workspace, user, and chat tab its own isolated chat runtime and blocks same-tab controls from starting overlapping turns (§4).
- Persists each turn's cloud-model consent decision on its reply and scopes signing keys and approval tokens by workspace and user (§5).
- Cancels an outgoing turn across pre-send checks, the data agent<sup>G7</sup>, its tools, and in-browser DuckDB<sup>G9</sup> queries on switch or supersession (§6).

## 2. Background technical context

```text
shared/agent/
└── HostedUserMessage/               (new)
src/clients/
├── DuckDbClient/                    (changed)
└── qetl/
    └── WorkspaceQuerySession/
src/components/ChatPanel/
├── ChatPanel/                       (changed)
├── ChatThreadStore/
├── ChatPanelStateManager/
└── useAvandarChatRuntime/           (changed)
    ├── createChatModelAdapter/      (changed)
    └── dataAgentTurnHelpers/        (changed)
src/components/privacy/
└── privacy-helpers/                 (changed)
src/lib/agent/dataAgent/
├── DataAgentHost.ts                 (changed)
└── createDataAgent/                 (changed)
```

<small>

| Unit | What it is |
| --- | --- |
| `HostedUserMessage` | Defines the per-turn hosted consent<sup>G12</sup> record stored on assistant messages and filters raw chat threads before they leave the browser. Called by chat turn preflight<sup>G17</sup> and hosted session title generation. |
| `DuckDbClient` | Runs SQL queries against the in-browser DuckDB-Wasm<sup>G9</sup> instance. Called by `WorkspaceQuerySession` to execute data-agent and explorer queries. |
| `WorkspaceQuerySession` | Loads a workspace's datasets into DuckDB<sup>G9</sup> and executes SQL on behalf of browser features. Sits between the data agent's<sup>G7</sup> browser host and `DuckDbClient`. |
| `ChatPanel` | The Ask Avandar side panel that hosts the session tabs, transcript, and composer. Mounts `useAvandarChatRuntime` through `ChatSessionRuntimeProvider`. |
| `ChatThreadStore` | Reads and writes persisted chat threads, including messages, pending clarifications<sup>G5</sup>, and case-type drafts<sup>G4</sup>, in browser `localStorage` keyed by workspace, user, and session. |
| `ChatPanelStateManager` | Holds live Ask Avandar panel UI state: open state, layout, attached context tray<sup>G6</sup>, pending clarification<sup>G5</sup>, and pending case-type draft<sup>G4</sup>. |
| `useAvandarChatRuntime` | Connects Assistant UI's<sup>G2</sup> local runtime<sup>G14</sup> to Avandar's session storage, consent preflight<sup>G17</sup>, and model or data-agent runners. |
| `createChatModelAdapter` | Implements Assistant UI's<sup>G2</sup> `adapter.run` for each chat turn, running preflight<sup>G17</sup> and consent checks before dispatching to the legacy hosted route<sup>G13</sup>, data agent<sup>G7</sup>, or local model. |
| `dataAgentTurnHelpers` | Owns per-session data-agent conversations, serializes concurrent asks, and bridges tool outputs and dashboard cards back into chat replies. |
| `privacy-helpers` | Runs pre-send privacy and bias consent modals (`decideIfDataCanCrossBoundary`), caches HMAC signing keys (`SessionSecret`), and queues single-use acknowledgement tokens (`PendingAcks`). |
| `DataAgentHost` | The host interface that data-agent tools call to run SQL, show question cards, add dashboard blocks, and request hosted consent<sup>G12</sup>. Implemented for the browser by `createBrowserDataAgentHost`. |
| `createDataAgent` | Wraps the Pi Agent<sup>G16</sup> (`@earendil-works/pi-agent-core`) tool-calling loop that drives hosted and offline data-agent turns. |

</small>

## 3. Shape of the solution

This section gives the end-to-end architecture across all three strands so the detailed sections below fit into one mental model. The three strands form a layered lifecycle pipeline: React mounts one isolated local runtime<sup>G14</sup> per `(workspaceId, userId, sessionId)` (§4), each turn checks and persists cloud-model privacy consent before sending anything off-device (§5), and cancellation flows down from that runtime through pre-send checks, serialized data-agent conversations, built-in tools, and DuckDB<sup>G9</sup> (§6).

Ask Avandar has no Stop button in the chat composer. In normal UI use, a user cancels a running turn by switching chat sessions (clicking another tab in the **Chats** strip, choosing a chat from **More chats**, reopening one from **Closed chats**, or clicking **New chat**) or by switching workspaces or accounts. Same-session controls wait until the active turn finishes. When a direct caller or programmatic run supersedes an active ask on the same conversation, the runner aborts the active ask and waits for it to settle before starting the next one.

```mermaid
%%{init: {'flowchart': {'wrappingWidth': 300}}}%%
flowchart TD
  Panel["ChatPanel / ChatSessionRuntimeProvider<br/>keys ChatSessionRuntimeScope by<br/>workspace, user, and session"]
  Scope["ChatSessionRuntimeScope<br/>owns one useLocalRuntime and<br/>cancels on unmount or switch"]
  Preflight["Model adapter preflight<br/>checks consent, tracks PendingHostedConsent,<br/>and prepares owner-scoped ack claims"]
  Legacy["Legacy hosted chat POST<br/>claims single-use acks at dispatch,<br/>guards late side effects, and cancels fallback toast"]
  AgentRunner["Hosted or offline data-agent runner<br/>isolates conversations per adapter,<br/>drains active asks, and cancels<br/>fallback toast"]
  PiAgent["Pi Agent loop<br/>aborts prompt and ends at<br/>finishTurn when signal aborts"]
  Host["createStoppableHost and browser host<br/>races tool waits and forwards signal"]
  DuckDb["WorkspaceQuerySession and DuckDB<br/>runs conn.send and calls cancelSent"]
  UiSurfaces["Chat cards, Data Explorer wait,<br/>and tool ConsentModal"]

  Panel -->|"remounts on key change"| Scope
  Scope -->|"turn abortSignal"| Preflight
  Preflight -->|"legacy hosted route"| Legacy
  Preflight -->|"data-agent route"| AgentRunner
  AgentRunner -->|"per-ask AbortController"| PiAgent
  PiAgent -->|"tool signal"| Host
  Host -->|"signalled SQL"| DuckDb
  Host -->|"abortable UI waits"| UiSurfaces
```
> *Switching sessions or accounts unmounts the outgoing runtime scope, aborting its turn signal through preflight<sup>G17</sup>, serialized conversations, tools, and DuckDB<sup>G9</sup> without affecting the incoming session's runtime.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **Pi Agent<sup>G16</sup>** | The `@earendil-works/pi-agent-core` loop that drives model calls and browser tool execution. |
> | **ack<sup>G1</sup>** | A short-lived HMAC-signed consent acknowledgement token<sup>G1</sup> verified by the chat edge function. |
> | **PendingHostedConsent** | In-memory tracker that holds an uncommitted cloud-model consent decision until `adapter.run` finishes (§5.2). |
> | **finishTurn** | Pi Agent<sup>G16</sup> lifecycle hook that ends the loop when the turn signal is aborted (§6.3). |
> | **conn.send / cancelSent** | DuckDB-Wasm's<sup>G9</sup> pending query API used to cancel an in-flight browser SQL query on abort (§6.3). |

No database schema, migration, or server auth protocol changes. Persisted consent outcomes live in `metadata.custom.hostedUserMessage` inside browser-stored chat threads, and every other new structure is in-memory coordination state or an optional `AbortSignal` threaded through existing interfaces.

## 4. Mounting one chat runtime per workspace, user, and session isolates turns across switches and prevents overlapping turns

This strand covers how Ask Avandar owns a chat turn at the React layer, how user-facing session and account switches cancel outgoing work cleanly, and how same-session UI controls avoid starting a second turn while one is already running.

### 4.1 Each workspace, user, and chat session mounts its own isolated chat runtime

#### The Problem

Previously, `ChatPanel` mounted a single `useAvandarChatRuntime` instance and switched sessions inside `useChatSessionLifecycle` by calling `runtime.thread.reset(nextMessages)`. Calling `reset` on a shared Assistant UI<sup>G2</sup> local runtime<sup>G14</sup> while an `adapter.run` promise was still pending left both sessions sharing one abort lifecycle, could drop the outgoing run's clean `runEnd` settlement, and risked persisting the incoming session's messages or context tray<sup>G6</sup> under the outgoing session owner<sup>G20</sup>.

#### The Solution

`ChatPanel` now wraps `ChatViewTranscriptSync` and `ChatThread` in `ChatSessionRuntimeProvider`, which keys `ChatSessionRuntimeScope` by `buildChatSessionRuntimeKey({ workspaceId, userId, sessionId })`.

**File: `src/components/ChatPanel/useAvandarChatRuntime/ChatSessionRuntimeProvider/ChatSessionRuntimeProvider.tsx`**

```tsx {7-16}
export function ChatSessionRuntimeProvider({
  children,
}: Readonly<Props>): ReactNode {
  const workspaceId = useCurrentWorkspace().id;
  const userId = useCurrentUser()?.id;
  const sessionId = useChatSessions()?.index.selectedId;
  const runtimeKey = buildChatSessionRuntimeKey({
    workspaceId,
    userId,
    sessionId,
  });
  return (
    <ChatSessionRuntimeScope key={runtimeKey}>
      {children}
    </ChatSessionRuntimeScope>
  );
}
```

When any of `workspaceId`, `userId`, or `sessionId` changes (or becomes undefined, producing `"__empty__"`), React unmounts the outgoing `ChatSessionRuntimeScope` and mounts a new one. On unmount, `useChatSessionLifecycle`'s cleanup runs `detachActiveChatSession`. It saves the outgoing thread (overlaying any uncommitted cloud-model consent decisions via `PendingHostedConsent.applyToMessages`, covered in §5.2), pending clarification<sup>G5</sup>, pending case-type draft<sup>G4</sup>, and attached context tray<sup>G6</sup> under the outgoing `ChatSessionOwner`. It then increments `chatGenerationRef` (the session generation<sup>G11</sup> counter that marks earlier async callbacks stale), clears the per-turn refs (`lastTurnRef`, `titleMaskRef`, which stores the turn's hosted-title masking function, and `pendingHostedConsentRef`), and calls `runtime.thread.cancelRun()`. The outgoing `adapter.run` settles in its own unmounted local runtime<sup>G14</sup> and emits `runEnd` without touching the incoming runtime's repository or abort controller.

To keep `useChatRuntimeRefs`'s post-render `useEffect` synchronization from overwriting the outgoing session's snapshot before `useChatSessionLifecycle` detaches it, `_syncRefs` updates `contextTrayRef`, `pendingClarificationRef`, `pendingCaseTypeDraftRef`, and `activeSessionSnapshotRef` only when `workspaceId`, `userId`, and `selectedId` still match the active snapshot. On mount of the incoming scope, `useInitialThreadMessages` reads `ChatThreadStore.readRecord` synchronously so the thread renders immediately, and `useChatSessionLifecycle` loads the matching context tray<sup>G6</sup> and pending cards into `ChatPanelStateManager`.

```mermaid
%%{init: {'wrappingWidth': 280, 'flowchart': {'nodeSpacing': 55, 'rankSpacing': 55}}}%%
stateDiagram-v2
  state "No active owner (#95;#95;empty#95;#95;)" as Empty
  state "Scope mounted and idle" as Idle
  state "Scope mounted and running turn" as Running
  state "Unmount runs detachActiveChatSession" as Detaching
  state "Outgoing adapter.run settles alone" as Settling

  [*] --> Empty: Missing workspace,<br/>user, or session
  [*] --> Idle: Valid owner key<br/>mounts scope
  Empty --> Idle: Owner key resolves
  Idle --> Running: User submits message<br/>or kickoff runs
  Running --> Idle: Run completes and<br/>persists on runEnd
  Running --> Detaching: Session, workspace,<br/>or account changes
  Idle --> Detaching: Session, workspace,<br/>or account changes
  Detaching --> Settling: Persists old owner, bumps<br/>generation, calls cancelRun
  Settling --> [*]
```
> *Unmounting the keyed scope separates outgoing cancellation and settlement from the newly mounted session's runtime.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **`__empty__`** | Sentinel runtime key used when workspace, user, or session ID is missing. |
> | **`detachActiveChatSession`** | Cleanup helper that saves the outgoing thread and pending cards under the old owner. |
> | **`cancelRun`** | Assistant UI<sup>G2</sup> call that aborts the outgoing session's active turn signal. |
> | **`runEnd`** | Assistant UI<sup>G2</sup> event fired when a turn finishes, triggering thread persistence. |
> | **`adapter.run`** | Per-turn model adapter coroutine that runs preflight<sup>G17</sup> and dispatches the reply. |

Keyed mounting introduces two runtime behaviors:

- **New case-design chats defer their automatic opening prompt until React StrictMode's mount-and-cleanup cycle finishes.** Under React StrictMode, mounting a fresh keyed scope runs effects, immediately runs cleanup (`detachActiveChatSession`, which increments `chatGenerationRef` and cancels any active run), and mounts again. Calling `runtime.thread.append` synchronously inside the load effect cancelled the automatic case-design kickoff<sup>G3</sup> and saved an empty assistant message. `_syncSessionPanel` now schedules that kickoff inside a `queueMicrotask` that checks `refs.chatGenerationRef.current === generation` before appending. `loadChatSessionState` also computes `shouldStartKickoff` from `!hasConversation && sessionKind === "case-design"`, ignoring hidden view event<sup>G22</sup> entries (`ChatViewEvent`, which record which app page the user opened) so a new case-design session that already recorded a page marker still starts its kickoff.
- **Remounting `ChatThread` resets transient composer and scroll state.** Because `ChatThread` and `Composer` live inside `ChatSessionRuntimeScope`, switching sessions or accounts remounts them. Any unsent composer draft text is cleared and thread scroll position resets to default on switch.

### 4.2 Page navigation, Regenerate with the error, and clarification cards wait until the active turn finishes

#### The Problem

Even inside a single chat session, four UI hooks and controls could disrupt or overlap a running turn. First, navigating to another page updates the hidden view event<sup>G22</sup> in the chat transcript via `useChatViewTranscript`; calling `threadRuntime.reset(coalescedMessages)` mid-run replaced Assistant UI's<sup>G2</sup> running assistant message with a completed message and unlocked the composer. Second, **Regenerate with the error** in `RegenerateErrorBanner` stayed clickable during an active run. Third and fourth, submitting a clarification<sup>G5</sup> card (`useClarificationSubmission`) or triggering discovery recovery<sup>G8</sup> on one (`useDiscoveryRecovery`, which abandons a failed local value-lookup query and asks the data agent<sup>G7</sup> to try another column or lookup) did not check `runtime.getState().isRunning`. In addition, `useClarificationSubmission` could await privacy consent or audit recording and then clear the incoming session's pending clarification or append an answer to an unmounted runtime.

#### The Solution

All four entry points now enforce live thread idle state and request ownership:

**File: `src/components/ChatPanel/useChatViewTranscript/useChatViewTranscript.ts`**

```typescript {7-9,13}
export function useChatViewTranscript(): void {
  ...
  useEffect(
    function syncViewEventIntoThread() {
      // A reset replaces Assistant UI's running message with a completed one.
      // Defer until idle so navigation cannot make a live turn look finished.
      if (isRunning || lastSyncedSnapshot.current === snapshot) {
        return;
      }
      ...
      threadRuntime.reset(coalescedMessages);
    },
    [isRunning, snapshot, threadRuntime],
  );
}
```

Because `isRunning` is in the effect dependency array, a route change during an active run skips the reset without updating `lastSyncedSnapshot`, and once the turn becomes idle the effect runs and writes the latest page snapshot into the hidden trailing view event<sup>G22</sup>.

In `RegenerateErrorBanner`, the button now binds `disabled={isRunning}` from `useThread(prop("isRunning"))`. In `useDiscoveryRecovery`, the callback returns immediately when `!request || runtime.getState().isRunning`. In `useClarificationSubmission`, a `useLayoutEffect` tracks the mounted `request` in `activeRequestRef` (clearing it on cleanup), and `_submitClarificationAnswer` checks `isInactive()` (`activeRequestRef.current !== request || runtime.getState().isRunning`) before starting, after awaiting `resolveClarificationAnswer`, and after awaiting `ClarificationAuditEntryClient.recordOutcome`. Existing composer send buttons (`ChatComposerEditor`, `ChatTextareaComposer`) and **Try again** (`ActionBarPrimitive.Reload`) already gate on running state in Assistant UI<sup>G2</sup>.

## 5. Each chat turn persists its cloud-model consent decision, and signing keys and acknowledgement tokens are scoped to one workspace and user

This strand builds on §4's session isolation to ensure that hosted consent<sup>G12</sup> decisions survive interruption, session switches, reloads, and account switches, and that single-use acknowledgement tokens and HMAC signing keys cannot cross user or turn boundaries.

### 5.1 Each cloud-model chat turn records its consent decision on its paired assistant message

#### The Problem

Previously, cancelling a user-message bias consent prompt returned a translated "message not sent" reply without structured metadata, and accepting **Use suggestion** had no persisted record linking the original user message to its approved rewrite. Later turns, data-agent recaps, and hosted session title requests could re-read raw thread history and send a previously denied, interrupted, or pre-rewrite user message to a cloud model.

#### The Solution

`HostedUserMessage` (`shared/agent/HostedUserMessage/HostedUserMessage.ts`) defines a persisted per-turn decision stored on the turn's paired assistant message under `metadata.custom.hostedUserMessage`: either `{ status: "excluded" }` or `{ status: "approved", text?: string }`. This metadata persists user-message bias consent checked by `doesUserMessageNeedConsent` on typed chat messages, whereas §6.3's abortable `openConsentModal` covers all five `ConsentModal` variants (including PII, health, composite, and explicit-consent prompts for tool value lookups, SQL assumptions, dictionary suggestions, and PDF region assist). `_getDecision` validates the stored object strictly so malformed shapes (for example `{ status: "approved", text: 42 }` or `null`) return `undefined` instead of counting as approval.

`HostedUserMessage.filterMessages` runs on the raw thread before empty assistant messages are stripped, pairing each user message at index `i` with `messages[i + 1]` when that next message has role `"assistant"`.

**File: `shared/agent/HostedUserMessage/HostedUserMessage.ts`**

```typescript {16-27}
function _filterUserEntry<Message extends ThreadMessageLikeShape>(
  ...
): { entry?: FilteredHostedThreadEntry<Message>; skippedIndex?: number } {
  const { config, message, index } = options;
  const isLatest = config.latestUser?.index === index;
  const skippedIndex = isLatest
    ? undefined
    : _getPairedAssistantIndex({ messages: config.messages, index });
  const decision = isLatest
    ? config.latestUser?.decision
    : _getDecision(
        skippedIndex !== undefined
          ? config.messages[skippedIndex]?.metadata
          : undefined,
      );
  if (decision?.status === "excluded") {
    return { skippedIndex };
  }
  if (decision?.status === "approved") {
    const isRewritten = decision.text !== undefined;
    const text = decision.text ?? config.getText(message, index);
    return { entry: { message, index, text, isRewritten } };
  }
  const text = config.getText(message, index);
  if (!isLatest && config.needsConsent?.({ message, text, index })) {
    return { skippedIndex };
  }
  return { entry: { message, index, text, isRewritten: false } };
}
```

When an earlier user message is marked `excluded`, or carries no valid decision while `doesUserMessageNeedConsent` returns true (covering both cancelled-before-authorization turns and legacy threads saved before this change), `_filterUserEntry` drops the user message and sets `skippedIndex` so the immediately following assistant message is dropped too. An assistant message that carries `{ status: "excluded" }` on its own is also dropped.

Consider a concrete three-turn thread where the user mentions a dataset gadget<sup>G10</sup> named `Sales` (stored as the raw `ChatMentionToken` `@{dataset:11111111-1111-4111-8111-111111111111}`, which holds only the gadget type and UUID, never its name):

1. Turn 1: user writes `"Women are lazy in @{dataset:11111111-1111-4111-8111-111111111111}"` (matching `detectBias`'s gender-generalization rule) and cancels the consent modal. Its paired assistant message holds `{ status: "excluded" }`, or no decision at all.
2. Turn 2: user writes `"Summarize primitive regions in @{dataset:11111111-1111-4111-8111-111111111111}"` (matching `detectBias`'s loaded-descriptor rule), clicks **Use suggestion**, and accepts the rewrite suggestion (`'Replace loaded descriptors with neutral ones: "low-income", "emerging", or the country/region name your data references.'`). On the data-agent path, `_buildLatestHostedDecision` also passes any accepted rewrite through `restoreMentionTokensFromLocalText`, which replaces any echoed local mention such as `@"Sales"` back with `@{dataset:11111111-1111-4111-8111-111111111111}` (matching longer local mentions first) before recording `{ status: "approved", text }` so a real gadget<sup>G10</sup> name is never baked into hosted payloads.
3. Turn 3: user writes `"Break that down by county"`.

When Turn 3 prepares its hosted payload through `filterHostedTurnMessages` and `makeFilteredHostedTurnMessagesFromThread`, Turn 1 and its paired assistant reply are omitted completely. Turn 2 is emitted with its rewritten text (`isRewritten: true`): on the data-agent path, any raw mention tokens in the approved text remain tokens so vault masking<sup>G21</sup> replaces real gadget<sup>G10</sup> names with placeholders before sending text off-device, while the legacy hosted route<sup>G13</sup> substitutes generic gadget type labels (such as `@"a dataset"`). Turn 3 is emitted as written. Offline turns still read the unmasked local thread (`localMessages` with readable `@"Name"` mentions and `localTokenMessages` with raw mention tokens intact), updating only when the active turn itself accepted a suggestion rewrite.

Hosted session title generation applies the same boundary: `requestStoredSessionTitle` checks `_findTitleableAssistant` (rejecting an assistant marked `excluded` or empty), filters hosted history with `filterHostedTurnMessages` (requiring both the target assistant and at least one kept user message), and `buildChatSessionTitleExcerpt` runs `HostedUserMessage.filterMessages` again before masking and building the excerpt. Offline title requests skip `filterHostedTurnMessages` (so unmarked messages are not filtered by `doesUserMessageNeedConsent`), while `buildChatSessionTitleExcerpt` still applies explicit `HostedUserMessage` decisions (`excluded` or `approved`) and the turn's mask.

### 5.2 In-memory consent tracking preserves mid-modal and mid-audit decisions before the turn finishes

#### The Problem

If a session is detached while a bias consent prompt is open or while HMAC token minting and `ConsentAuditEntryClient.recordConsentDecision` are still running, Assistant UI<sup>G2</sup> has not yet received the return value of `adapter.run`. Without an in-flight overlay, `detachActiveChatSession` would serialize an assistant message with no `hostedUserMessage` metadata, losing either the `excluded` mark or an already-clicked **Use suggestion** approval.

#### The Solution

`PendingHostedConsent` (`src/components/ChatPanel/useAvandarChatRuntime/PendingHostedConsent.ts`) stores uncommitted decisions on `pendingHostedConsentRef`, keyed by `assistantMessageId` and scoped to `{ workspaceId, userId, sessionId, generation, userMessageId }` (never storing ack<sup>G1</sup> tokens).

1. At the start of `_runChatModelTurn`, `_startTurnTracker` creates a turn tracker bound to Assistant UI's<sup>G2</sup> `unstable_assistantMessageId` and `unstable_parentId` and prunes stale or already-committed entries.
2. Inside `checkUserMessageConsent`, as soon as `doesUserMessageNeedConsent` returns true, `emitIfActive({ status: "excluded" })` records `excluded` before opening the modal or checking sign-in.
3. In `openConsentModal` (`src/components/privacy/privacy-helpers/openConsentModal.tsx`), `settle` invokes `args.onDecision(decision)` synchronously before closing the modal or resolving the promise. `decideIfDataCanCrossBoundary` forwards that outcome via `onModalDecision`, and `_buildDecisionForwarder` immediately updates the tracker to `{ status: "approved", text? }` (restoring mention tokens on the data-agent path) or `{ status: "excluded" }` before async minting or audit writes finish.
4. `PendingHostedConsent.applyToMessages` overlays matching in-scope entries onto assistant messages lacking committed metadata in three places: `serializeOwnedSessionMessages` (used by both `detachActiveChatSession` on switch/unmount and `_persistCompletedRunThread` on `runEnd`) and `_buildFilteredTurn` (when a superseding turn inspects the thread before the prior turn finishes).
5. When `_runChatModelTurn` dispatches to local mode, `tracker.clear()` removes the pending entry so offline answers never receive hosted consent<sup>G12</sup> metadata. On cloud completion (or stopped consent), `tracker.wrap(result)` merges the final decision into the returned `ChatModelRunResult.metadata` so Assistant UI<sup>G2</sup> commits it into thread state, and `_persistCompletedRunThread` prunes committed IDs.

```mermaid
%%{init: {'markdownAutoWrap': false, 'flowchart': {'nodeSpacing': 45, 'rankSpacing': 55}}}%%
stateDiagram-v2
  state "Bias detected: tracker<br/>records excluded" as PendingExcluded
  state "Modal settles synchronously<br/>via onDecision" as ModalSettled
  state "Tracker holds approved<br/>(optional rewrite)" as PendingApproved
  state "Session switch overlays<br/>decision into storage" as DetachedOverlay
  state "Local mode clears tracker" as ClearedLocal
  state "Cloud adapter returns<br/>metadata and prunes" as Committed

  [*] --> PendingExcluded: checkUserMessageConsent starts
  PendingExcluded --> DetachedOverlay: Switched or aborted<br/>before approval
  PendingExcluded --> ModalSettled: User clicks action<br/>or signal aborts
  ModalSettled --> PendingApproved: User approves or<br/>picks Use suggestion
  ModalSettled --> PendingExcluded: User cancels<br/>or signal aborts
  PendingApproved --> DetachedOverlay: Switched during async<br/>mint or audit
  PendingApproved --> ClearedLocal: Mode resolves to local
  PendingApproved --> Committed: Cloud turn completes
  PendingExcluded --> Committed: Denied stop result returns
  DetachedOverlay --> [*]
  ClearedLocal --> [*]
  Committed --> [*]
```
> *Recording `excluded` up front and updating synchronously on modal settlement ensures neither a mid-modal switch nor a mid-audit switch loses the user's decision.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **`checkUserMessageConsent`** | Preflight<sup>G17</sup> step that checks a user message for bias and opens the consent modal. |
> | **`onDecision`** | Synchronous callback invoked by `openConsentModal` when the user clicks an action or the signal aborts. |

### 5.3 Consent signing keys and single-use acknowledgement tokens are scoped to workspace, user, and queue order

#### The Problem

Two module-scope caches previously omitted user or turn ownership:

1. `SessionSecret` cached HMAC signing keys in `Map<Workspace.Id, Promise<CachedSecret>>`. Because navbar sign-out and password sign-in are SPA transitions that keep the JS module alive, signing in as a second user in the same workspace reused the first user's cached HMAC key and produced invalid ack<sup>G1</sup> signatures against the server, which derives signing keys from both workspace and authenticated user.
2. `PendingAcks` queued tokens in `Map<payloadHash, PendingAck>` and chat preflight<sup>G17</sup> consumed them before dispatch. An aborted turn or a data-agent turn (which does not use legacy hosted route<sup>G13</sup> acks<sup>G1</sup>) consumed tokens prematurely, and two concurrent turns with identical text could overwrite or steal each other's token.

#### The Solution

`SessionSecret` now keys `CACHE` by `JSON.stringify([owner.workspaceId, owner.userId])`. `PendingAcks` now keys `QUEUE` by `JSON.stringify([workspaceId, userId, payloadHash])` holding an ordered array of `{ ackToken, payloadHash, expiresAt, sequence }` entries with a monotonic `nextSequence` counter.

**File: `src/components/privacy/privacy-helpers/PendingAcks.ts`**

```typescript {9,17-28}
async function _prepareAckForText(
  options: Readonly<PendingAckLookup & { ackToken?: string }>,
): Promise<() => string | undefined> {
  if (!_hasOwner(options)) {
    return () => {
      return undefined;
    };
  }
  const maxSequence = nextSequence;
  const payloadHash = await SessionSecret.hashTextPayload(options.text);
  _gc();
  const key = _buildQueueKey({
    workspaceId: options.workspaceId,
    userId: options.userId,
    payloadHash,
  });
  const target = _findMatchingEntry({
    entries: QUEUE.get(key),
    ackToken: options.ackToken,
    maxSequence,
  });
  return () => {
    _gc();
    if (!target || !_removeEntry({ key, target })) {
      return undefined;
    }
    return target.ackToken;
  };
}
```

Take two concurrent same-text turns for the same user and workspace: Turn A enters `_prepareAckForText` when `nextSequence === 1` and entry `(seq: 1, token: T1)` is queued; while Turn A awaits `hashTextPayload`, Turn B registers `(seq: 2, token: T2)`. Turn A binds `target` with `sequence <= 1` (`T1`) and never steals `T2`. If Turn A is abandoned or routes to the hosted data agent<sup>G7</sup> or offline model, its claim closure is never invoked and `T1` stays queued until claimed or expired (5-minute TTL). When `preparePendingConsentAcks` builds claims for a filtered thread, `_buildLastUserIndexByText` deduplicates repeated texts to their newest filtered occurrence, binds the latest user message to its exact `latestAckToken`, and `_dispatchTurnByMode` invokes `args.consumeConsentAcks()` synchronously only when dispatching to `runHostedChatPostTurn` (after local-mode and hosted data-agent turns have already returned).

The two non-chat cloud-consent callers adopt the same owner-and-token contract: data-dictionary AI suggestions (`DictionarySuggestions.approveRequest`) pass `{ workspaceId, userId, ackToken: consent.payload.ackToken }` and consume the unused ack<sup>G1</sup> for the rewritten text when choosing **Use suggestion** causes the caller to return an `"edited"` skip instead of sending, and the PDF table import assistant (`runRegionModelAssist`'s `_askToSend`) passes `{ workspaceId, userId, text, ackToken: consent.payload.ackToken }` before posting to `chat/:workspaceId/extract-measurements`.

```mermaid
%%{init: {'markdownAutoWrap': false, 'flowchart': {'nodeSpacing': 50, 'rankSpacing': 55}}}%%
stateDiagram-v2
  state "Token queued under<br/>workspace, user, hash, sequence" as Queued
  state "Claim bound to exact token<br/>or sequence <= maxSequence" as Prepared
  state "Token removed synchronously<br/>and attached to request" as Claimed
  state "Token removed after<br/>5-minute TTL expires" as Expired

  [*] --> Queued: registerAck stores token
  Queued --> Prepared: prepareAckForText<br/>binds target
  Prepared --> Queued: Turn abandoned or<br/>routed to agent/offline
  Prepared --> Claimed: Legacy POST or non-chat<br/>caller invokes claim
  Prepared --> Expired: _gc sweeps expired entry
  Queued --> Expired: _gc sweeps expired entry
  Claimed --> [*]
  Expired --> [*]
```
> *Binding a claim at prepare time keeps an abandoned or data-agent turn from consuming a token, while scoping by owner and sequence prevents a concurrent turn from stealing a newer approval.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **`registerAck`** | Enqueues a newly minted ack<sup>G1</sup> token under `(workspaceId, userId, payloadHash)` with a monotonic sequence number. |
> | **`prepareAckForText`** | Hashes the message text and binds a single-use claim closure to the matching queued entry without removing it. |
> | **`maxSequence`** | Snapshot of the queue's monotonic sequence counter taken before hashing the text. |
> | **`_gc`** | Internal sweep that removes entries past their five-minute token expiry. |
> | **TTL** | Time to live; five minutes, matching the signed acknowledgement token<sup>G1</sup>'s expiry. |

## 6. Cancelling a chat turn aborts every stage from pre-send checks to in-browser SQL execution

This strand traces what happens once a turn's `AbortSignal` fires (from §4's session switch or from programmatic supersession), how hosted and offline data-agent conversations serialize asks without competing first turns, and where cancellation intentionally stops.

### 6.1 Pre-send checks, cloud chat requests, and offline fallback prompts stop waiting when a turn is cancelled

#### The Problem

Several asynchronous steps outside the Pi Agent<sup>G16</sup> loop awaited promises directly: gadget<sup>G10</sup> loading, consent preflight<sup>G17</sup>, dataset metadata and page context loading, Supabase auth session retrieval before opening the hosted agent stream (`streamProxy`), legacy hosted route<sup>G13</sup> POSTs, post-response SQL/clarification<sup>G5</sup>/dashboard side effects, and the offline fallback<sup>G15</sup> notification. Aborting the turn left callers blocked until those waits settled, or allowed late responses to mutate page state whenever the turn aborted without bumping `chatGenerationRef`.

#### The Solution

`runUntilAborted` (`src/lib/utils/runUntilAborted.ts`) checks `signal.throwIfAborted()`, races `operation()` against a one-shot `abort` listener on `signal`, re-checks `signal.throwIfAborted()` after the race, and removes its listener in `finally`. It releases the caller immediately while letting an already-started operation settle independently in the background.

Every preflight<sup>G17</sup> and dispatch wait now runs through `runUntilAborted` and guards post-await side effects with `isTurnAbandoned()` (`abortSignal?.aborted || isGenerationStale()`):

- `prepareAndConsentTurn` wraps `prepareTurnMessages` and `prepareTurnConsent`.
- `readDataAgentTurnContext` wraps `loadDataAgentDatasets` and `readAgentPageContext`, checking `signal?.throwIfAborted()` between them so a stopped turn does not start a page read after datasets resolve.
- `_createProxyStreamFn` in `runDataAgentTurn` wraps `AvaSupabase.db().auth.getSession()` in `runUntilAborted` before calling `streamProxy`.
- `runHostedChatPostTurn` wraps `APIClient.post` in `runUntilAborted` and skips `titleMaskRef`, `lastTurnRef`, and response application when aborted.
- `applyChatModelTurnResponse` guards SQL assumption consent (`decideIfDataCanCrossBoundary` wrapped in `runUntilAborted`), SQL application to Data Explorer, `waitForAppliedSqlOutcome`, `recordClarificationShown`, dashboard block queueing, and case-type creation with `_isAbandoned`.
- `runHostedAgentTurn`, `runLocalChatTurn`, and `recoverFromChatFailure` return `{ content: [] }` when abandoned instead of entering error recovery or surfacing fallback text.
- `offerOfflineChatFallback` accepts `signal?: AbortSignal`, hides the Mantine notification (`notifications.hide`) on abort, and resolves `false` without starting an offline turn.

### 6.2 Each chat runtime isolates its own data-agent conversations and waits for an active ask to settle before starting the next one

#### The Problem

Previously, hosted and offline data-agent runners stored conversations in module-global `Map`s keyed only by `${workspaceId}:${chatGeneration}` (omitting both `userId` and `sessionId`), and conversation lookup was asynchronous. Two concurrent first turns on the same chat could both miss the map and create competing Pi Agents<sup>G16</sup>; rewinding<sup>G19</sup> the thread (such as regenerating from an earlier turn) could replace a conversation while an earlier ask was still mutating its active-turn state (`turnRef`); and remounted runtimes or different users sharing a browser tab could collide on conversation entries or cached dataset metadata (`DataAgentDatasetCache`).

#### The Solution

`createChatModelAdapter` creates one `conversationScope = {}` per adapter instance. `runDataAgentTurn` and `runOfflineDataAgentTurn` resolve their conversation map via `getScopedConversations` (`WeakMap<object, Map<string, DataAgentConversation>>`, falling back to a module map only for direct callers without a scope). Keys use `buildConversationKey`, which JSON-encodes `[workspaceId, currentUser?.id ?? "", sessionId ?? "", chatGeneration]` so delimiter characters in IDs cannot collide. `DataAgentDatasetCache` similarly scopes its `sessionStorage` key by `userId` when signed in.

Inside `askConversationDataAgent`, draining an active ask and claiming the conversation are split so selection and ask publication happen in one synchronous turn of the event loop:

**File: `src/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers.ts`**

```typescript {11-21,26-30}
export async function askConversationDataAgent(
  options: Readonly<AskConversationDataAgentOptions>,
): Promise<ChatModelRunResult> {
  const { conversations, turn } = options;
  turn.abortSignal?.throwIfAborted();
  if (turn.isStale?.()) {
    return { content: [] };
  }
  const key = buildConversationKey(turn);
  let current = conversations.get(key);
  while (current?.activeAsk) {
    await stopActiveAsk({
      conversation: current,
      activeAsk: current.activeAsk,
      turn,
    });
    if (turn.isStale?.()) {
      return { content: [] };
    }
    current = conversations.get(key);
  }
  turn.abortSignal?.throwIfAborted();
  if (turn.isStale?.()) {
    return { content: [] };
  }
  // Claim the current conversation in the same stack as the last idle check.
  return _askTurnConversation({
    options,
    selected: getTurnConversation(options),
  });
}
```

When an active ask exists, `stopActiveAsk` calls `_abortCurrentTurn` (clearing `lastShownQuery`, setting `conversation.stoppedTurn = conversation.turnRef.current`, and aborting `activeAskController`), then waits for `activeAsk` to settle under `runUntilAborted` on the newer turn's signal. Once idle, `getTurnConversation` synchronously creates or fetches the conversation (replacing it on `"rewound"` via `_dropConversation`), `startConversationTurn` installs fresh `results` and `dashboardCards` arrays, and `recordConversationAsk` assigns `conversation.activeAsk` before awaiting the ask. Each ask gets its own `AbortController` (`conversation.activeAskController`) in `_askAgent`, so supersession aborts both offline preparation and Pi Agent<sup>G16</sup> even when the caller passed no external `abortSignal`.

When an ask settles:

- **Kept turn (`isTurnKept` is true):** records `lastAsk` with `isKept: true`, runs `onKept` (calling `inputs?.onReplied?.()` so dashboard cards the user already resolved are marked as reported to the agent and not sent again, and calling `logShownQuery` to log `chat.sql_generated`), and returns the unmasked reply and data parts.
- **Discarded turn (aborted, superseded, or stale):** runs `_discardTurnResults` to remove the turn's unsurfaced query results from the conversation's `resultsByTurn` history (so later plugin AI tools cannot read results that were never shown to the user) and clears `lastShownQuery`; skips `onReplied` so resolved dashboard cards remain queued for the next turn; suppresses errors other than `AbortError` by throwing `_toStoppedAskError(turn)`; and records `lastAsk` with `isKept: false` only if `agent.state.messages.length` grew (meaning the prompt actually reached Pi Agent<sup>G16</sup>).

That record drives both retry detection and follow-up recaps: `isKept: false` suppresses `isRetry` in `getTurnConversation` so re-sending the same thread after a stopped run is not treated as a retry of a completed reply, while `_buildConversationPrompt` uses `lastAsk.messageCount` to compute unsent user messages. Suppose Turn 1 ("Count rows") reached Pi Agent<sup>G16</sup> before stopping (`lastAsk = { messageCount: 1, isKept: false }`), Turn 2 ("Group by state") was aborted during preflight<sup>G17</sup> before reaching Pi Agent (so `lastAsk` stays at `messageCount: 1`), and Turn 3 ("Only active rows") runs next. Because `apiMessages` has 3 user messages and `lastAsk.messageCount` is 1, `unsentMessages` holds `[Turn 2, Turn 3]` (length 2 > 1), so `_buildConversationPrompt` recaps Turn 2 ahead of Turn 3 rather than dropping Turn 2. If Pi Agent has never received an ask on this conversation (`isNew || lastAsk === undefined`), it recaps the entire filtered thread.

```mermaid
%%{init: {'markdownAutoWrap': false, 'flowchart': {'nodeSpacing': 55, 'rankSpacing': 55}}}%%
stateDiagram-v2
  state "Conversation idle" as Idle
  state "Drain prior activeAsk<br/>via stopActiveAsk" as Draining
  state "Synchronous claim via<br/>getTurnConversation" as Claiming
  state "Active ask with per-ask<br/>AbortController" as Active
  state "Settled kept: log analytics,<br/>mark cards" as Kept
  state "Settled discarded: splice<br/>results, skip analytics" as Discarded
  state "Clear activeAsk and<br/>return conversation to idle" as Finished

  [*] --> Idle
  Idle --> Draining: activeAsk exists
  Draining --> Claiming: Prior ask settles<br/>and loop sees idle
  Idle --> Claiming: No activeAsk
  Draining --> [*]: Newer turn<br/>aborted or stale
  Claiming --> Active: Publishes activeAsk synchronously
  Active --> Kept: Resolves while<br/>isTurnKept is true
  Active --> Discarded: Aborted, superseded,<br/>or stale
  Kept --> Finished
  Discarded --> Finished
  Finished --> [*]
```
> *A turn never starts or replaces a conversation while another ask is active, and publishing `activeAsk` in the same synchronous stack prevents concurrent first turns from creating two agents.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **`activeAsk`** | Promise tracking the currently running data-agent turn on a conversation. |
> | **`stopActiveAsk`** | Helper that aborts the active turn and waits for its promise to settle. |
> | **`getTurnConversation`** | Synchronous selector that returns or replaces the session's data-agent conversation. |
> | **`isTurnKept`** | Check confirming the turn was not aborted, superseded, or made stale before settling. |

### 6.3 The data-agent loop, its built-in tools, and in-browser DuckDB queries stop on abort, while five background operations finish safely

#### The Problem

Before this change, `DataAgentHost` methods took no `AbortSignal`, Pi Agent's<sup>G16</sup> `finishTurn` hook did not check `signal?.aborted` (so an on-device model would run a full follow-up completion after a cancelled tool call), `createOfflineDataAgent` did not check abort around `_prepareQuestion` (the offline routing, dataset profiling, and value-matching step), and `DuckDbClient.runRawQuery` executed `conn.query(sql)` instead of DuckDB-Wasm's<sup>G9</sup> cancellable `conn.send(sql)` pending-query API while `abortDuckDbQuery` fired `conn.cancelSent()` without awaiting it before closing the connection.

#### The Solution

Cancellation now runs end to end across the data agent<sup>G7</sup>, its tools, the browser host, and DuckDB-Wasm<sup>G9</sup>:

1. **Pi Agent<sup>G16</sup> loop (`createDataAgent` and `createOfflineDataAgent`):** `createDataAgent`'s `ask(message, signal)` checks `signal?.throwIfAborted()`, attaches a one-shot `abort` listener calling `agent.abort()`, tracks `turnCounter.wasAborted`, and returns `{ text: "", ...run }` instead of throwing on abort. Inside `_createAgent`, `finishTurn(_turn, signal)` returns `{ action: "end" }` whenever `signal?.aborted` is true, preventing Pi Agent from scheduling another model call after a stopped tool. `createOfflineDataAgent`'s `_askPrepared` checks `signal?.throwIfAborted()` before and after `_prepareQuestion` so a stop during offline routing or profiling never starts `dataAgent.ask`.
2. **Built-in tools and `createStoppableHost`:** `runQueryTool`, `planQueryTool`, `lookupValuesTool`, `askUserTool`, and `addDashboardBlockTool` each wrap `options.host` with `createStoppableHost({ host, signal })` using Pi Agent's<sup>G16</sup> tool-execution `signal`. `createStoppableHost` wraps `showQuery`, `approveValuesForModel`, `askUser`, `addDashboardBlock`, `readColumnValues`, and `checkQuery` in `runUntilAborted` and forwards `signal` into each call. `createPlaceholderRestoringHost` (which restores vault<sup>G21</sup> placeholders before tools touch local data) forwards `signal` through `checkQuery` and `readColumnValues` (and request objects), `createBrowserDataAgentHost` forwards `signal` into `WorkspaceQuerySession.runQuery`, `showQuestionCard`, and its `approveValuesForModel` call to `decideIfDataCanCrossBoundary`, and `runDataAgentTurn` overrides `approveValuesForModel` with `approveValuesForHostedModel`, which likewise forwards `request.signal`.
3. **Host side effects:** `showQueryInChat` passes `request.signal` to `WorkspaceQuerySession.runQuery` and skips pushing the result card when `request.signal?.aborted`. `createConversationAgentHost`'s `_showQuery` and `_showQuestionCard` reject or return early if aborted, stale, or superseded. `addAgentDashboardBlock` calls `_throwIfBlockStopped` before and after resolving dashboard candidates so late editor queues or cards are suppressed. `waitForAppliedSqlOutcome` listens on `signal` and settles `"unknown"` immediately on abort.
4. **Cancellable DuckDB<sup>G9</sup> row queries (`duckDbRawQuery` and `abortDuckDbQuery`):** When `options.signal` is present on a row-returning query (`returnType: "js"`, as opposed to Parquet blob exports), `_queryArrowTable` uses DuckDB-Wasm's pending query API (`conn.send(sql)` followed by `reader.readAll()`) instead of `conn.query(sql)`. `abortDuckDbQuery` registers a one-shot `abort` listener that calls `connection.cancelSent()` and returns an async cleanup function awaited in `_executeRawQuery`'s `finally` block before `client.closeConnection(conn)`.

**File: `src/clients/DuckDbClient/duckDbRawQuery/duckDbRawQuery.ts`**

```typescript {8-15}
async function _queryArrowTable(
  options: Readonly<{
    conn: duckdb.AsyncDuckDBConnection;
    sql: string;
    signal?: AbortSignal;
  }>,
): Promise<arrow.Table<Record<string, arrow.DataType>>> {
  const { conn, sql, signal } = options;
  if (!signal) {
    return conn.query<Record<string, arrow.DataType>>(sql);
  }
  const reader = await conn.send<Record<string, arrow.DataType>>(sql);
  const batches = await reader.readAll();
  signal.throwIfAborted();
  return new Table(batches);
}
```

#### Five background operations that intentionally finish after a stop

Five operations do not cancel mid-flight by design or runtime limit and finish in the background at these boundaries:

| Boundary | Behavior when the chat turn stops |
| --- | --- |
| **SQL already applied to Data Explorer** | `waitForAppliedSqlOutcome` resolves `"unknown"` so the data agent<sup>G7</sup> stops waiting, while the SQL already placed in the Data Explorer editor keeps running on screen. |
| **QETL<sup>G18</sup> dataset loading and leases** | `WorkspaceQuerySession` forwards `signal` to `QueryMediator` after `assertWorkspaceMembership`, where `createQetlQueryRunner` checks `signal?.throwIfAborted()` at entry and passes `signal` to `DuckDbClient.runRawQuery`; Parquet and relation loading inside `QueryMediator` is not cancelled mid-flight and holds its `DatasetDuckDbCoordinator` lease until safe cleanup finishes. |
| **Offline question preparation and WebLLM<sup>G23</sup> calls** | `_prepareQuestion` (routing, dataset profiling, value matching) and an already-started on-device WebLLM<sup>G23</sup> completion can finish in the background; `_askPrepared` re-checks `signal` before starting Pi Agent<sup>G16</sup>, and `finishTurn` prevents any further model turn. |
| **Plugin AI tool handlers** | `_runConversationPluginAiTool` does not pass `signal` to `WorkspaceQuerySession.runQuery` or `invokePluginAiToolHandler`, so an already-started plugin tool handler finishes in the background while the stopped turn discards its reply. |
| **Started metadata reads and audit writes** | `runUntilAborted` releases the turn wait immediately; already-started gadget<sup>G10</sup>, dataset, page, `ConsentAuditEntryClient`, and `ClarificationAuditEntryClient` requests settle on their own without updating UI state. |

## 7. Interface changes

The walkthrough author had no browser automation available. The diagram shows the affected controls and overlays.

Ask Avandar has no Stop button and adds no new controls. Existing UI surfaces in the chat panel and floating overlays change behavior during an active turn or cancellation:

```text
+-------------------------------------------------------------------+
| Ask Avandar                                       [New chat] [X]  |
| [Chat 1*] [Chat 2] [More chats v] [Closed chats v]   <- (A)       |
+-------------------------------------------------------------------+
|                                                                   |
|  [Thread viewport - remounts on session/account switch (A)]       |
|   User: Count rows by state                                       |
|   Assistant: (...)  <- cancelled on switch; no Stop button        |
|                                                                   |
+-------------------------------------------------------------------+
| /!\ That query failed                                             |
|     [Explanation...]           [Regenerate with the error] <- (B) |
+-------------------------------------------------------------------+
| [Pending case-type draft card]                             <- (C) |
|   (persisted under outgoing owner on switch, reloaded per tab)    |
+-------------------------------------------------------------------+
| [Pending clarification card + failed-lookup recovery]      <- (D) |
|   (submit and discovery recovery blocked while running;           |
|    unmounted card cannot update incoming session)                 |
+-------------------------------------------------------------------+
| [Attached context tray]                                    <- (E) |
| [Composer: draft resets on switch (A)]     [Offline] [Send]       |
+-------------------------------------------------------------------+

Floating overlays dismissed automatically when turn signal aborts:
  (F) ConsentModal ("Consider rephrasing", "Personal data detected",
      "Health information detected", "Review before sending",
      "Send to AI?") -> closes as cancelled, notifying synchronously
  (G) Offline fallback notification -> hides without starting turn

Key:
  (A) Switching tabs, New chat, More chats, Closed chats, or changing
      workspace/account remounts ChatSessionRuntimeScope, cancelling
      the outgoing run and resetting unsent composer draft and scroll.
  (B) Regenerate with the error is now disabled while isRunning is true.
  (C) Case-type draft card is saved and restored under its exact owner.
  (D) Clarification submit and discovery recovery no-op while running;
      in-flight consent/audit checks activeRequestRef before applying.
  (E) Context tray persists per session owner without cross-tab leaks.
  (F) openConsentModal closes on signal abort and records excluded.
  (G) offerOfflineChatFallback hides its Mantine notification on abort.
```

## 8. Decisions

- **Mount a fresh chat runtime and thread subtree for each `(workspaceId, userId, sessionId)` key so switching sessions or accounts remounts them cleanly.** Rejected: keeping one shared `useLocalRuntime` and calling `runtime.thread.reset()` on switch. Resetting a shared runtime shares one abort lifecycle between outgoing and incoming turns and prevents clean outgoing `runEnd` settlement. Remounting isolates both lifecycles completely, at the cost of resetting unsent composer drafts and scroll position on switch. Reversal evidence: an Assistant UI<sup>G2</sup> runtime API that isolates per-session abort controllers and `runEnd` settlement without unmounting the thread subtree, or product feedback requiring preserved unsent drafts across tab switches.
- **Schedule a new case-design chat's automatic opening turn in a microtask guarded by the session's generation counter<sup>G11</sup> instead of appending synchronously in `useEffect`.** Rejected: calling `runtime.thread.append` directly during the load effect. Under React StrictMode, keyed mounting runs mount -> cleanup (`detachActiveChatSession`) -> remount, which immediately cancelled the kickoff<sup>G3</sup> and persisted a blank assistant turn. Reversal evidence: moving kickoff creation out of React effects into a session-creation command in the chat session store.
- **Store each turn's cloud-model consent decision on its paired assistant message (`metadata.custom.hostedUserMessage`) and overlay in-flight decisions from memory before the turn finishes.** Rejected: an in-memory set of denied message strings. A text set disappears on reload, cannot distinguish a later approved turn with identical wording, and cannot carry **Use suggestion** rewrites into follow-up payloads and session titles. Reversal evidence: migrating chat threads to server-side storage where consent status is a dedicated column per message row.
- **Let SQL already applied to the Data Explorer finish running on screen while ending the data agent's<sup>G7</sup> wait (`waitForAppliedSqlOutcome` resolves `"unknown"`).** Rejected: cancelling the Data Explorer's active `useDataQuery` when the chat switches sessions. The user is viewing the Data Explorer directly and did not cancel the explorer's query. Reversal evidence: user reports that switching chat tabs should also cancel slow explorer queries.
- **Use DuckDB-Wasm's<sup>G9</sup> `conn.send(sql)` and `conn.cancelSent()` only when a caller supplies an `AbortSignal`, keeping `conn.query(sql)` for unsignalled calls.** Rejected: switching every DuckDB query unconditionally to `conn.send`. Keeping `conn.query` for unsignalled internal and export paths avoids changing behavior where cancellation is never requested while making signalled agent queries cancellable and awaiting `cancelSent()` before closing the connection. Reversal evidence: DuckDB-Wasm deprecating `conn.query` or showing identical behavior across all export and internal queries.
- **Bind single-use consent acknowledgement tokens during preflight<sup>G17</sup> by workspace, user, payload hash, and queue order, and consume them only when sending a legacy hosted route<sup>G13</sup> POST.** Rejected: consuming tokens during preflight or keying by bare `payloadHash`. Preflight consumption burned tokens on cancelled and data-agent turns, and bare hash keys allowed concurrent same-text turns or another user in the same tab to claim the wrong approval. Reversal evidence: retiring the legacy hosted `chat/:workspaceId/messages` POST route once all chat turns run through the data-agent proxy.

## 9. Deliberately not handled

- **No Stop button in Ask Avandar.** Adding a user-facing cancel button to the composer is out of scope for this branch; cancellation in the UI happens through session, workspace, or account switches.
- **Preserving unsent composer drafts and scroll position across session switches.** Remounting `ChatSessionRuntimeScope` resets both; persisting per-session drafts or scroll offsets is left for follow-up if needed.
- **Mid-flight cancellation of QETL<sup>G18</sup> dataset loading, WebLLM<sup>G23</sup> completions, plugin AI tool handlers, or already-started audit writes.** Switching chats isolates the new runtime immediately. An outgoing turn may still wait for offline preparation, a model call or a plugin handler to finish. Its late reply cannot update the new chat.
- **Cancelling SQL already handed to the Data Explorer.** The explorer owns its query once applied; stopping the chat turn only ends the agent's wait.
- **Full Playwright E2E suite rerun.** Automated coverage on this branch is provided by the targeted 155-file (1,388-test) frontend Vitest unit and real-runtime integration suite; a full Playwright browser E2E run was not executed on this revision.

## 10. Open questions

1. Is resetting unsent composer draft text and scroll position on chat-tab switch acceptable as the trade-off for keyed `ChatSessionRuntimeScope` isolation, or should composer drafts be stored per session in `ChatPanelStateManager` in a follow-up?
2. Should `_runConversationPluginAiTool` pass the tool's `AbortSignal` into `WorkspaceQuerySession.runQuery` and `invokePluginAiToolHandler` in a follow-up so long-running plugin AI tools can also cancel mid-flight?
3. When a user switches chat tabs after SQL has already been applied to the Data Explorer, is letting that Data Explorer query continue running on screen the desired UX, or should switching tabs cancel the explorer's `useDataQuery` too?

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. Confirm the shared local Supabase stack is running (this branch changes no database schema, migrations, or seed definitions, so no `ava supabase switch` or `pnpm db:reset` is needed). Start the local dev server:

   ```sh
   pnpm dev
   ```

2. Open the printed URL and sign in with the seeded development account defined in `seed/SeedData.ts`.
3. Open a page outside the Data Explorer, such as `/avandar-labs/data-manager`, open the **Ask Avandar** chat panel, and ask a data question against a workspace dataset:

   > Count all rows in the dataset grouped by state

4. While the run is in progress (Ask Avandar has no Stop button), click **New chat** or select another tab in the **Chats** strip.
   - **Before this change:** the outgoing run could keep waiting on its query or consent prompt, emit late result cards or analytics, or interfere with the incoming chat's runtime.
   - **Now:** the outgoing run cancels cleanly, the incoming chat opens isolated with no late cards or replies, and any unsent composer draft or scroll position in the previous tab resets on remount.
5. Open a fresh chat in hosted mode. Send the following test question.

   > Why are women in rural areas poor?

   In **Consider rephrasing**, choose **Cancel**. Switch chats, return and ask “Only California?” Check the outgoing request in the browser’s Network panel. The first question should remain visible locally and be absent from the hosted request and title excerpt.
6. In another fresh chat, repeat the test question and choose **Use suggestion**. Check that the outgoing request contains the suggested wording. The automated tests in step 9 also switch sessions while the modal blocks the underlying chat controls and while the approval audit is pending.
7. Open **Data Explorer**, open **Ask Avandar**, and ask a data question that applies SQL to the explorer. Once SQL appears in the editor, switch chat tabs while the query is still executing. Confirm the cancelled agent turn stops waiting while the SQL already placed in the **Data Explorer** continues running on screen.
8. On **Data Explorer**, run a failing SQL query so the **That query failed** banner appears above the composer, then send a chat message.
   - **Before this change:** **Regenerate with the error** stayed enabled mid-run, and navigating to another page mid-run reset the thread and unlocked the composer for an overlapping turn.
   - **Now:** **Regenerate with the error** stays disabled while the turn is running, and navigating away mid-run defers the hidden view-change sync until the turn finishes.
9. Concurrent first turns, account-switch HMAC secret isolation, StrictMode case-design kickoffs<sup>G3</sup>, and exact abort races cannot be triggered reliably by hand. Run the targeted frontend test suite (155 files and 1,388 tests at review time).

   ```sh
   pnpm test:frontend --no-cache src/components/ChatPanel/useAvandarChatRuntime src/components/ChatPanel/ChatSessionProvider src/components/ChatPanel/ChatSessionStore src/components/ChatPanel/ChatThreadStore src/components/ChatPanel/ChatContextTrayStore src/components/ChatPanel/ChatSessionTitle src/components/ChatPanel/ChatViewEvent src/components/ChatPanel/useChatViewTranscript src/components/ChatPanel/ChatThread/RegenerateErrorBanner src/components/ChatPanel/PendingClarificationBlock src/components/ChatPanel/ChatThread/Composer src/components/ChatPanel/ChatThread/AgentDashboardBlockPart src/lib/agent/dataAgent src/clients/DuckDbClient src/components/privacy/privacy-helpers src/components/privacy/ConsentModal shared/agent/HostedUserMessage shared/agent/chatTitle src/lib/dataDictionaries/DictionarySuggestions src/views/DataManagerApp/DataImportView/ManualUploadView/PdfTablePicker/runRegionModelAssist
   ```

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Ack (acknowledgement token, ack token) | A short-lived, HMAC-signed proof token that the browser mints after the user approves sending sensitive or biased text to a cloud AI model. The chat edge function verifies it before forwarding the request. |
| **G2** Assistant UI | The third-party React chat library (`@assistant-ui/react`) that manages Ask Avandar's thread state, message list, and composer lifecycle. |
| **G3** Case-design kickoff (kickoff) | The automatic opening assistant turn that Ask Avandar triggers when a user opens a brand-new case-design chat session. |
| **G4** Case-type draft | An in-progress ontology case-type proposal attached to an Ask Avandar chat session, persisted alongside the thread in browser storage until the user applies or discards it. |
| **G5** Clarification (clarification card, pending clarification) | An interactive question card shown in Ask Avandar when the data agent<sup>G7</sup> needs the user to disambiguate a question or pick from stored column values before continuing. |
| **G6** Context tray | The tray of datasets, views, or other workspace items a user attaches to an Ask Avandar chat session so the data agent<sup>G7</sup> can reference them. |
| **G7** Data agent | The browser-hosted AI agent loop that answers questions about workspace datasets by running DuckDB<sup>G9</sup> queries, looking up stored values, asking clarification<sup>G5</sup> questions, and proposing dashboard blocks. |
| **G8** Discovery recovery | The fallback action on a clarification<sup>G5</sup> card that abandons a failed local value-lookup query and asks the data agent<sup>G7</sup> to try a different column or lookup. |
| **G9** DuckDB-Wasm (DuckDB) | The in-browser analytical SQL engine that executes queries against a workspace's Parquet datasets without sending raw rows to a server. |
| **G10** Gadget (dataset gadget) | A workspace object (such as a dataset or chart) linked or mentioned in chat via `@` mentions (`ChatMentionToken`), which can be masked before leaving the browser. |
| **G11** Generation counter (session generation) | A monotonic per-runtime counter (`chatGenerationRef`) incremented whenever a chat session unmounts or switches, used to detect and ignore stale async callbacks from an earlier turn. |
| **G12** Hosted consent | The pre-send privacy and bias approval flow that asks the user whether a message or data value may leave the browser for a cloud AI model. |
| **G13** Legacy hosted route (legacy hosted chat) | The older non-agent cloud chat endpoint (`POST /chat/:workspaceId/messages`) used when a chat turn does not run through the data-agent streaming proxy. |
| **G14** Local runtime | An instance of Assistant UI's<sup>G2</sup> `useLocalRuntime` that holds one chat thread's live messages, running status, and turn `AbortController` in browser memory. |
| **G15** Offline fallback | A toast notification offered when a cloud chat turn fails, letting the user retry the question with an on-device model instead. |
| **G16** Pi Agent | The `@earendil-works/pi-agent-core` tool-calling loop that orchestrates model requests, streaming, aborts, and browser tool execution for the data agent<sup>G7</sup>. |
| **G17** Preflight | The pre-send stage of a chat turn that loads referenced gadgets<sup>G10</sup>, checks cloud-model privacy and bias consent, filters thread history, and prepares consent ack<sup>G1</sup> claims before dispatching a request. |
| **G18** QETL | Avandar's browser-side query and dataset-loading layer (`WorkspaceQuerySession` and `QueryMediator`) that coordinates DuckDB<sup>G9</sup> dataset leases and executes SQL over Parquet files. |
| **G19** Rewind (rewound) | Regenerating or branching from an earlier point in a chat thread so the thread history diverges from what the in-memory data agent<sup>G7</sup> previously saw, requiring a fresh conversation instance. |
| **G20** Session owner | The `(workspaceId, userId, sessionId)` tuple (or `(workspaceId, userId)` for signing keys and acks<sup>G1</sup>) that owns a chat thread, consent decision, or cached secret. |
| **G21** Vault masking (vault) | The data agent's<sup>G7</sup> client-side privacy mechanism that replaces sensitive gadget<sup>G10</sup> names and values with opaque placeholders before sending prompts to a cloud model, then restores them in the reply shown to the user. |
| **G22** View event (view marker) | A hidden record (`ChatViewEvent`) stored inside a chat thread to note which Avandar page the user navigated to, giving the data agent<sup>G7</sup> current-page context. |
| **G23** WebLLM | The on-device browser LLM runtime used to run Ask Avandar turns locally without sending data to a cloud provider. |

</small>
