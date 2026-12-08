# Data model

## Review directory

Canonical review state lives under
`$XDG_STATE_HOME/ava-review/<repo-key>/<branch-key>/<scope-key>/`.
An unset or relative `XDG_STATE_HOME` uses `$HOME/.local/state`.

| File | Contents |
| --- | --- |
| `threads.json` | Version 1 local threads, including stable thread and message IDs, anchors, category, severity, state, outdated flag, and author roles |
| `viewed.json` | Version 1 file-view records with state, content hash, update time, and source |
| `guide.json` | Version 1 guide groups and annotations |
| `guide.md`, `summary.md`, `test-plan.md`, `walkthrough.md` | Review artifacts written by review producers |
| `pdfs/<branch-slug>--<scope-slug>-walkthrough.pdf` | Optional walkthrough PDF |

Thread updates use `threads.lock` and viewed updates use `viewed.lock`.
Shared JSON is written to a synced sibling and renamed atomically. Review
directories use mode `0700` and written files mode `0600`. Missing shared
files start empty when a document can be written. Unsupported versions and
invalid documents stay untouched.

## Browser projection

| Canonical feature | Browser representation |
| --- | --- |
| Open local thread | difit thread with distinct thread and message IDs preserved |
| Line or range anchor | Old or new side with one line or range |
| File or diff anchor | First displayed line of the file, or first eligible file in guide order |
| Reviewer's human message | difit's editable `User` author |
| Resolved thread | Hidden from the browser and retained on disk |
| GitHub PR thread or reply | Combined with local threads in the browser from the private GitHub record |

| Browser action | Canonical update |
| --- | --- |
| New local thread | An open `comment` with its server IDs and a line or range anchor |
| New `User` message | A human message attributed to the configured reviewer |
| Edit or delete a human reply | Update its body or remove the reply |
| Resolve | Keep the thread with state `resolved` |

Canonical edits preserve authorship, message IDs, and anchor metadata.
An adopted base-ref anchor records the current HEAD commit. Worktree
comparisons leave the commit unset.

## Viewer-private files

The review directory's `.difit-wrapper/` holds `github.json`, `held.json`,
`session.json`, and saved conversation IDs in `claude-session` or
`codex-session`. The runtime record contains the process ID, difit and shell
ports, shell URL, comparison, and launch time. It is removed on normal exit.
Configuration is read from the XDG config directory, never from the
repository (see [config.md](config.md#location)).
Legacy review files are detected by metadata to display a notice.

### The GitHub sync record

`github.json` records PR message IDs, sync metadata, offline queues, and PR
content. `content.threads` contains PR-only threads in difit's server shape.
`content.localReplies` stores PR messages attached to local thread IDs.
```jsonc
{
  "version": 1,
  "content": { "threads": [], "localReplies": [] },
  "comments": {
    "<difit message id>": {
      "status": "pending" | "draft" | "published" | "failed",
      "nodeId": "PRRC_…",       // the GitHub comment, once it exists
      "threadId": "PRRT_…",     // the GitHub review thread it is in
      "root": true,             // it opened that thread
      "url": "https://github.com/o/r/pull/7#discussion_r…",
      "body": "the body last agreed with GitHub",
      "error": "the last failure, if any",
      "removal": "delete" | "resolve" // removed in difit while GitHub was unreachable
    }
  },
  // GitHub pull writes awaiting confirmation from difit
  "pullReservations": {
    "<difit message id>": {
      "entry": { "status": "published", "nodeId": "PRRC_…" },
      "bodies": [["projected body", "2026-12-07T12:00:00Z"]],
      "baseline": ["previous agreed body", "2026-12-07T11:00:00Z"]
    }
  },
  // tentative removal IDs and the messages they affected
  "pendingPullRemovals": { "<difit message id>": ["<root id>", "<reply id>"] },
  // viewed-file changes GitHub does not have yet, latest per path
  "queuedViewed": { "src/a.rs": true },
  // last observed viewed document for detecting offline edits after relaunch
  "viewedBaseline": { "version": 1, "files": {} },
  // whether the last lookup found no open PR
  "viewedUnlinked": false,
  // a review submit GitHub has not taken yet
  "queuedSubmit": { "event": "COMMENT" | "APPROVE" | "REQUEST_CHANGES", "body": "…" }
}
```

- `pending`: marked for the PR in dif, not on GitHub yet. The shell saves the
  ID and private draft body before forwarding the browser request to difit.
- `draft`: in the reviewer's pending GitHub review, visible only to them.
- `published`: on the PR. Submitting the review turns every draft published.
- `failed`: GitHub rejected it; editing the comment retries. A call that could
  not reach GitHub never sets it: the comment stays `pending`.

The optional `pullReservations` map keeps incoming IDs private across a
relaunch while difit may still be applying a pull. It records attempted body
and timestamp pairs and the previous agreed browser value, when present.
A confirmed body projection or removal clears its reservation. A status
change alone leaves the reservation in place while a browser edit is pending.
`pendingPullRemovals` keeps tentative GitHub removals out of reseeding across
relaunch. Cached private content remains available until a later pull confirms
the removal or finds the thread open again.

`removal`, `queuedViewed`, and `queuedSubmit` are the offline queue: they are
sent once GitHub is reachable (viewed changes once viewed sync can run), and
cleared when GitHub has them (see
[integrations.md](integrations.md#offline)).

Comments pulled from GitHub get the message id `gh:<node id>`. `body` is
compared both ways: a different body in difit is a local edit to push, a
different body on GitHub is a remote edit to pull. Entries are removed when the
comment is deleted or its thread resolved, on either side.

The session's live GitHub state (the PR, the pending review, sync status, the
viewed-file events, the connection) is never written here. The browser reads it, with these
comments, from `/__wrap/github.json`.

### The held comments

`held.json` saves local pending message IDs when bulk dispatch is active.

## Addressing and ports

A recognized remote yields a lowercase `owner/repo` key. A local repository
uses `_local/<dir-slug>-<root-hash>`. The branch key combines a branch slug and
eight hash digits. Worktree scope keys are `dot`, `working`, and `staged`.
Other scopes use `at-<scope-slug>-<scope-hash8>`.

Preferred ports use 32-bit FNV-1a over the slash-separated repository, branch,
and scope keys. The browser shell adds `-shell` before hashing. Preferred ports
are in 4500 through 4999. An occupied port uses a free port selected by the OS.
