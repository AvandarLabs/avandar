# How difit shares a local code review with review skills

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>219</td><td>Insertions (+)</td><td>22,671</td></tr>
> <tr><td>Added</td><td>124</td><td>Deletions (-)</td><td>5,661</td></tr>
> <tr><td>Deleted</td><td>7</td><td>Net change</td><td>+17,010</td></tr>
> </table>

</small>

## 1. Purpose

A reviewer could discuss code in difit's<sup>G6</sup> browser, but a review prepared by a skill did not appear there. Browser comments lived in a checkout-specific transcript. The skills used a separate directory. The wrapper now opens the same local review as the skills when both select the same repository, branch and comparison<sup>G5</sup>.

This change:

- Stores the review where either tool can reopen it (§4).
- Synchronizes browser comments, replies, edits and resolutions with the local discussion (§5).
- Keeps messages addressed to a pull request separate from instructions for the local agent (§6).
- Dismisses a viewed mark<sup>G14</sup> when the file changes after the reviewer reads it (§7).
- Routes preparation, critique and response requests to the appropriate skill (§8).

## 2. Background technical context

The wrapper separates the shared file format from the code that presents a review in difit<sup>G6</sup>.

```text
apps/difit-wrapper/src/
├── protocol/      (new)
├── bridge/        (new)
├── difit/         (changed)
├── web/           (changed)
├── github/        (changed)
├── viewer_state/  (new)
├── inject/        (changed)
└── tui/           (changed)
```

<small>

| Unit | What it is |
| --- | --- |
| `protocol` | Defines the versioned files that review skills<sup>G12</sup> and the wrapper share for conversations, viewed files and guides<sup>G9</sup>. It derives the directory from the repository, branch and comparison<sup>G5</sup> and applies validated updates to threads<sup>G13</sup> and viewed files under separate locks. |
| `bridge` | Translates between the shared conversation document and the comments held by the live difit<sup>G6</sup> process. The poller calls it to seed a session, adopt browser edits and reconcile concurrent changes. |
| `difit` | Starts and controls the difit<sup>G6</sup> process that renders the selected comparison<sup>G5</sup> in the browser. Its poller coordinates the bridge with GitHub synchronization. |
| `web` | Serves the browser shell on top of difit<sup>G6</sup> and adds review controls, guide<sup>G9</sup> navigation and wrapper-owned routes. It records whether each new message is local or intended for the pull request before forwarding a browser save. |
| `github` | Synchronizes pull-request conversations and viewed-file state through the GitHub CLI. It keeps those messages visible in the browser without exposing them to review skills<sup>G12</sup> as local instructions. |
| `viewer_state` | Stores wrapper-private files inside the selected review directory<sup>G11</sup>, including the GitHub record, held message IDs and session metadata. Review skills<sup>G12</sup> do not read this subdirectory. |
| `inject` | Finds open local conversations whose latest message came from the reviewer and builds requests for the agent pane<sup>G1</sup>. Its dispatcher supports held and immediate delivery. |
| `tui` | Owns the terminal application and the lifetime of the agent pane<sup>G1</sup>, difit<sup>G6</sup> process, poller and browser shell. Its startup code selects the comparison<sup>G5</sup> and opens the matching review directory<sup>G11</sup>. |

</small>

## 3. Shape of the solution

The wrapper runs the terminal interface, a web shell<sup>G15</sup> and a poller. The shell serves the review controls and proxies difit<sup>G6</sup>, the process that renders the diff and holds the live comments in memory. Review skills<sup>G12</sup> can write the shared files without contacting either process. The poller combines local conversations from `threads.json` with PR messages from the private `github.json` for display. It excludes GitHub message IDs when it converts browser edits back into local instructions.

```mermaid
flowchart TD
  Skills["Review skills"] <-->|"local review files"| Store["Shared review directory"]
  Store <-->|"local conversations"| Poll["Wrapper poller"]
  Poll <-->|"versioned comments"| Difit["Live difit server"]
  Shell["Browser controls and web shell"] <-->|"comment saves"| Difit
  Shell -->|"viewed marks"| Store
  Shell -->|"PR drafts"| Private["Private GitHub record"]
  Poll <-->|"PR messages and queue"| Private
  Poll <-->|"pull and push"| GitHub["GitHub pull request"]
```

> *The browser shows both kinds of conversation. Only local messages reach the files that review skills<sup>G12</sup> read.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **PR** | A pull request on GitHub. |

Reviewed source `12b28f79daaa7875e813ebd7a44ab43b7c20f974`, compared from merge base `ae44e2cb5c9d0da340800f7d84cd78fba37789e9`. Source paths below are relative to `apps/difit-wrapper/`.

## 4. Repository, branch and comparison select the review directory

Independent tools derive the same review directory<sup>G11</sup> from Git and the comparison<sup>G5</sup> argument. An absolute `XDG_STATE_HOME` supplies the state root. An unset, empty or relative value falls back to `$HOME/.local/state`. Under it, the wrapper opens `ava-review/<repo-key>/<branch-key>/<scope-key>/`. An accepted origin yields lowercase owner and repository segments. A repository without a usable origin gets `_local/<slug>-<hash>` derived from the canonical common Git directory, so linked worktrees agree on repository identity.

The branch key<sup>G3</sup> appends eight lowercase hex digits of 32-bit FNV-1a, a hash of the branch's original bytes, to its ASCII slug. Two branches such as `feat/A` and `feat-a` have the same slug but different hashes. Detached HEAD uses `detached-<short SHA>`. The literal comparisons<sup>G5</sup> `.`, `working` and `staged` map to `dot`, `working` and `staged`. A ref uses `at-<slug>-<hash>` of its trimmed spelling. Selecting a ref name and selecting its current commit ID therefore opens two different reviews. With no explicit choice, local develop, remote develop, local main and remote main are probed in order.

| Shared artifact | What survives relaunch |
| --- | --- |
| `threads.json` | Thread<sup>G13</sup> ID, anchor<sup>G2</sup>, state, category, severity, outdated flag and ordered messages with IDs, authors, roles and timestamps |
| `viewed.json` | File path, state, content hash, timestamp and source |
| `guide.json`, `guide.md`, `summary.md`, `test-plan.md`, `walkthrough.md` | Group order and annotations, summary, test plan and walkthrough. A PDF can accompany the walkthrough. |
| Private subdirectory `.difit-wrapper/` | PR registry and queues, held comment IDs, runtime and agent session records |

A thread<sup>G13</sup> ID is unique among threads. A message ID is unique across all messages in the document. They are separate namespaces. Adopting a browser conversation preserves both IDs, so a reply can be identified independently of its thread, even when the root message and thread have different IDs.

### 4.1 Each writer rereads the document after acquiring its lock

A local comment save takes `threads.lock`. A viewed update takes `viewed.lock`. The writer exclusively creates the lock, retries for up to five seconds under contention and may evict one lock older than 30 seconds. Under the lock it rereads, validates and applies the changes that still match. For example, if a skill appends reply C after the poller plans reply B, the poller appends B to the fresh document containing C. A synced sibling file and atomic rename publish the result. Published state files use mode 0600, with private directories at 0700. The writer preserves corrupt or future-version documents and reports the read error. Git probes and HTTP round trips run outside these document locks<sup>G7</sup>.

## 5. The browser displays stored discussions on diff lines

A conversation can cover a line, range, whole file or whole diff. In difit<sup>G6</sup>, every visible conversation needs a line position. A line or range anchor<sup>G2</sup> projects to the corresponding diff side and position. A file anchor uses its first displayed line, falling back to the other side when the requested side has no displayed line. A diff-wide anchor uses the first eligible file in guide<sup>G9</sup> order, then the first file with a displayed line in difit's diff. If placement fails, the thread<sup>G13</sup> stays on disk. A category badge, optional severity and outdated label describe a marked thread. A plain comment has no badge. The displayed line alone cannot distinguish a file-wide comment from a line comment. Projection<sup>G10</sup> preserves the canonical anchor, so reopening a file-level discussion does not turn it into a comment about the first line. Adopted line anchors on ref comparisons<sup>G5</sup> record the current HEAD. Worktree anchors omit the commit.

### 5.1 The last confirmed snapshot distinguishes a removal from a new discussion

On startup the bridge seeds the live server. On subsequent polls it compares three sets of IDs and bodies.

| View | What it contains |
| --- | --- |
| Last agreed browser state | The local comments previously confirmed by difit<sup>G6</sup> |
| Current difit<sup>G6</sup> snapshot | Just the local part of the live conversation, after filtering private PR messages |
| Current stored state | Open threads<sup>G13</sup> in the latest `threads.json` that can appear in this diff |

A missing ID means different things before and after difit<sup>G6</sup> confirms it. Consider local thread<sup>G13</sup> T with message M reading “Which side?”:

1. Before T has ever appeared in the confirmed projection<sup>G10</sup>, its absence on the server calls for adding it.
2. After the server confirms T, a reviewer rewriting M to “Which side owns retries?” changes only the browser body. The bridge adopts the edit for a human message. If both sides edited M, the later update timestamp wins, with the text in `threads.json` winning a tie. Agent message bodies remain canonical.
3. When the reviewer resolves T, difit<sup>G6</sup> drops the thread<sup>G13</sup> from its snapshot. The bridge marks T resolved on disk. Removing a confirmed human reply removes that reply, while a missing agent reply can be projected again.
4. A stale browser save can reintroduce an ID. The bridge uses resolved state and IDs remembered as removed by this bridge session to suppress that replay. Saves carry the server version they were planned against. difit<sup>G6</sup> can merge a stale request by ID, so the bridge checks the returned snapshot before treating an intended removal as confirmed.

This process preserves concurrent edits but leaves a crash window between the browser's in-memory local edit and the next successful write. It does not track moved source lines. The stored outdated flag is supplied by a review producer.

```mermaid
stateDiagram-v2
    [*] --> Open
    Open --> Hidden: No displayable file or diff line
    Hidden --> Open: Placement returns
    Open --> Resolved: Confirmed browser removal
```

> *A thread<sup>G13</sup> hidden by placement is still open on disk. A reviewer resolving a displayed thread changes its stored state.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **Open** | A stored discussion that remains available for display and replies. |
> | **Hidden** | An open discussion with no line where this diff can display it. |
> | **Resolved** | A discussion the reviewer closed by removing it from the browser. |

## 6. PR-bound messages stay in the wrapper's private record

The **TUI / PR** toggle beside the comment box selects the local agent or GitHub. In bulk mode<sup>G4</sup> the TUI submit button says **Queue for TUI**. In eager mode<sup>G8</sup> it says **Send to TUI**. The PR button says **Add to PR review**, with "reply" added to each label in a reply box. The browser identifies the specific new PR message IDs in a save. One difit<sup>G6</sup> request may contain a local comment as well as a PR reply. Classifying the whole save from the last button clicked would put the local comment on GitHub. The shell checks the identified IDs against live comments and records the selected draft bodies privately before forwarding the save. If classification or persistence fails, the request fails before an unclassified draft can enter local review state.

`github.json` keeps PR-only threads<sup>G13</sup> and PR replies attached to local thread IDs separately. The GitHub synchronization pass reserves incoming message IDs and versions in the private file before changing difit<sup>G6</sup>. This lets a subsequent poll recognize its own projected edit after a lost acknowledgment. A pending removal retains recovery information so an incomplete pull or relaunch cannot turn a remote removal into a new local instruction. The browser can show a mixed conversation while an agent reading shared files sees only its local messages.

Offline work stays queued. The private record marks a new PR message pending until GitHub accepts it into the pending review and the status becomes draft. Submitting the review publishes drafts. A GitHub rejection records failure and a later edit allows retry. A lost network acknowledgment after GitHub applied a mutation can still result in a duplicate draft. Two wrapper processes on the same comparison<sup>G5</sup> can contend on private state.

```mermaid
stateDiagram-v2
    [*] --> Pending
    Pending --> Draft: GitHub accepts
    Pending --> Failed: GitHub rejects
    Failed --> Pending: Reviewer edits
    Draft --> Published: Submit review
```

> *An offline pending comment can wait on disk across a relaunch. A successful draft is visible to its author on GitHub until the review is submitted.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **Pending** | A local PR message that GitHub has not accepted. |
> | **Draft** | A message GitHub accepted into the pending review. |
> | **Failed** | A message GitHub rejected, which the reviewer can edit before retrying. |
> | **Published** | A draft included when the reviewer submitted the review. |

## 7. A viewed mark follows the bytes the reviewer saw

Marking a file viewed stores a SHA-256 of its current worktree bytes, or the sentinel `deleted` for a deleted file. When the Git watcher reports a settled change, the wrapper compares current hashes to the hashes in `viewed.json`. It dismisses a changed entry only if the locked reread still shows the same viewed hash. The prior hash remains as evidence of which version the reviewer read. A failed dismissal check is retried. The browser applies canonical updates without feeding the same change back as another reviewer toggle.

Suppose a reviewer marks `src/a.rs` viewed while disconnected. The private queue remembers the latest local intent per path while the PR is known or discovery is pending. On a matching PR comparison<sup>G5</sup> and checkout, the first active synchronization can queue a locally sourced viewed mark<sup>G14</sup> whose hash still matches a PR file. Subsequent pulls skip paths with queued intent, so an older unviewed status cannot cancel the offline mark. GitHub determines its own dismissed status. If lookup confirms there is no open PR, the local document still works.

```mermaid
stateDiagram-v2
    direction LR
    Unviewed --> Viewed: Reviewer marks file
    Viewed --> Dismissed: File hash changes
    Dismissed --> Viewed: Reviewer marks again
    Viewed --> Unviewed: Reviewer clears mark
```

> *Dismissing a viewed file preserves the prior hash. Viewing it again records the current hash.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **Unviewed** | A file the reviewer has not marked as read. |
> | **Viewed** | A file whose recorded hash matches the bytes the reviewer read. |
> | **Dismissed** | A previously viewed file whose bytes later changed. |

## 8. The guide and agent actions use the selected comparison

The prepared guide<sup>G9</sup> groups changed files in the order shown in the browser sidebar. The shell reads that guide and calculates each file's open local thread<sup>G13</sup> count, private PR thread count and viewed state when serving the groups. Generated groups stay out of review progress. Missing, invalid and newer-version guides have separate statuses. Legacy review files in the checkout can trigger a notice. Their content is not migrated. The repository's existing wrapper configuration remains available.

| Reviewer action | Agent request |
| --- | --- |
| **Prepare** | Claude receives `/review-prep <comparison>`. Codex receives `$review-prep <comparison>`. |
| **Critique** | Claude receives `/review-critique <comparison>`. Codex receives `$review-critique <comparison>`. The skill records its findings locally. |
| **Regenerate diff guide<sup>G9</sup>** or Ctrl+G | Claude receives `/review-prep guide <comparison>`. Codex receives `$review-prep guide <comparison>`. |
| **Send all** or individual send | Claude receives `/review-respond`. Codex receives `$review-respond`. The request includes the comparison<sup>G5</sup>, thread<sup>G13</sup> IDs, locations and quoted text. |

Opening the wrapper starts the agent pane<sup>G1</sup> idle. To select a request for the agent, the wrapper reads open conversations in `threads.json` whose last message came from a person. The first readable document establishes a baseline so reopening an old review does not resend its history. Restored held IDs remain eligible. Bulk mode<sup>G4</sup> holds candidates until sent, eager mode<sup>G8</sup> sends new ones as they arrive. In the terminal, the right pane runs the agent and the left pane shows difit<sup>G6</sup> activity. A ref comparison<sup>G5</sup> asks for verified focused fix commits. Working, staged and dot comparisons leave fixes in the current changes.

## 9. Decisions

The wrapper makes four choices where a different guarantee would make another design practical.

- **Detect a legacy transcript by filename and show a notice.** Automatic import would have to reconstruct the destination and identity of each message. The old files remain available to their existing reader. A tested conversion that preserves message IDs and distinguishes local from PR content would justify revisiting import.
- **Keep a confirmed browser copy between polls.** Comparing only the two current copies would make a new disk thread<sup>G13</sup> indistinguishable from one the reviewer removed. Confirmation adds another state to recover after a server restart. A browser API that reports explicit edit and removal events could replace inference from snapshots.
- **Classify new PR message IDs before forwarding a save.** One save can mix destinations. An unreadable registry can therefore block a PR-bound save until the wrapper can safely identify its messages. Separate local and PR save channels would remove the need to classify messages inside a mixed save.
- **Hash file contents for viewed state.** Two revisions can contain identical bytes. Hashing identifies the version read at file granularity and costs a file read when checking for dismissal. A reliable content identifier for every worktree entry, including uncommitted bytes, could replace hashing at dismissal time.

## 10. Deliberately not handled

Legacy transcripts remain on disk and require the older workflow to read. Opening the same comparison<sup>G5</sup> on a second machine does not transfer its local threads<sup>G13</sup> or viewed marks<sup>G14</sup>.

The implementation was verified at the source revision in §3. From the wrapper directory, the Rust checks run with `cargo test`, the opt-in live shell check with `cargo test --test web_shell_live -- --ignored`, and the frontend checks with `node --test tests/frontend/*.test.cjs`. Protocol fixtures exercise accepted and rejected stored documents. Fake server tests control version conflicts and failed acknowledgments. The live shell test exercises the real difit<sup>G6</sup> process. Frontend tests exercise tagged saves, retry ordering and viewed updates.

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. From the repository root, install the workspace dependencies with `pnpm install --frozen-lockfile`. Use a checkout with a committed change relative to the chosen base. A local review needs Git, Node, the difit<sup>G6</sup> package and a configured agent CLI.
2. Open the comparison<sup>G5</sup> with the repository command. The launcher takes a Git ref for a branch comparison.

   ```sh
   pnpm diff-review ae44e2cb5c9d0da340800f7d84cd78fba37789e9
   ```
3. If the guide<sup>G9</sup> is missing, choose **Prepare**. Wait for the file groups to appear. Start a comment and confirm its destination buttons say **TUI** and **PR**. In bulk mode<sup>G4</sup> its submit button should say **Queue for TUI**; selecting **PR** should change it to **Add to PR review** when the branch has a linked pull request. Return to **TUI**, save the comment and select **Send all**. Check the agent prompt for the comparison<sup>G5</sup> and thread<sup>G13</sup> ID.
4. Mark that file viewed. Edit its bytes and wait for the Git watcher to settle. The mark should become dismissed. Restore your test edit.
5. Relaunch the same comparison<sup>G5</sup>. Check that the local discussion survives. Resolve it and inspect the matching thread<sup>G13</sup> in that comparison’s `threads.json` (§4). Its state should be `resolved`.
6. For a repeatable check of protocol compatibility from the wrapper directory, run the following. Each fixture must produce the expected validation outcome.

   ```sh
   cargo test --test protocol_conformance
   ```

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Agent pane | The right side of dif's terminal interface, where Claude or Codex runs. The wrapper types review-skill requests into this pane after the reviewer chooses an action or sends a local comment. |
| **G2** Anchor | The location saved with a conversation in threads<sup>G13</sup>.json: a line, line range, whole file or whole diff, plus the old or new side of the diff. |
| **G3** Branch key | The directory-name component derived from the current branch name, with a short hash that keeps different branch names from collapsing to the same slug. |
| **G4** Bulk mode | The browser delivery mode that holds new local comments until the reviewer chooses Send all. |
| **G5** Comparison | The Git change being reviewed, such as changes from a base branch, the whole worktree, staged changes or unstaged changes. It is one input to the review directory<sup>G11</sup>. |
| **G6** Difit | The diff viewer that renders changed files and holds the comments shown in the browser. The `dif` wrapper runs it behind a web shell<sup>G15</sup>. |
| **G7** Document lock | The temporary lock file a writer must exclusively create before rereading and replacing threads<sup>G13</sup>.json or viewed.json. It prevents concurrent tools from silently overwriting one another's changes. |
| **G8** Eager mode | The browser delivery mode that sends each newly saved local comment to the agent pane<sup>G1</sup> immediately. |
| **G9** Guide (diff guide) | The prepared ordering and grouping of changed files that the terminal and browser use to guide a review. Its structured form is guide.json and its rendered form is guide.md. |
| **G10** Projection | The browser-compatible copy of an open conversation from threads<sup>G13</sup>.json. It uses a difit<sup>G6</sup> line position for display while preserving the conversation's original saved anchor<sup>G2</sup>. |
| **G11** Review directory | The local directory selected by repository, branch and comparison<sup>G5</sup> that holds the conversations, viewed-file state, guide<sup>G9</sup> and companion artifacts shared by review tools. |
| **G12** Review skill | One of the agent workflows that prepares a review, critiques changed code or responds to local comments by reading and updating the shared review files. |
| **G13** Thread | The stored form of one review conversation, including its location, open or resolved state and ordered messages. |
| **G14** Viewed mark | The record in viewed.json that says whether a reviewer has read a file and, when viewed, saves a hash of the bytes they saw. |
| **G15** Web shell | The wrapper's browser layer around difit<sup>G6</sup>. It adds review destinations, guide<sup>G9</sup> navigation, viewed-file controls and wrapper-owned routes while proxying difit's page and API. |

</small>
