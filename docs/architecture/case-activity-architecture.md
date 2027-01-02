# Case activity architecture

How a case records everything that happens to it, and how the activity feed
on the record page reads that record. Spec:
[case-comments-design.md](../archive/case-comments-design.md).

## The model

| Table | Holds | Written by |
| --- | --- | --- |
| `comments` | Each comment's current state | Members (insert), authors (body and `deleted_at`) |
| `comment_revisions` | Every body a comment had before its current one | `comments__record_revision` only |
| `comment_reactions` | One reaction per member per comment | Members, for themselves |
| `comment_mentions` | Members a comment mentions | `comments__sync_mentions` only |
| `activity_events` | Append-only log of every change to a case | Database triggers only |

Schemas: `supabase/schemas/21.comments.sql`, `22.*.sql`,
`23.comments__audit_triggers.sql`, and the feed function
`50.rpc_activity_events__get_case_page.sql`. Tests:
`supabase/tests/database/case_activity/` (`comment_audit_triggers`,
`activity_page`) and
`supabase/tests/database/permissions/rls_case_activity.test.sql`.

Details worth knowing:

- `comment_reactions` has an `id` primary key plus a unique
  `(comment_id, user_id)` constraint, so a member holds one reaction per
  comment.
- On insert, `comments__validate_subject` forces `created_at` and
  `updated_at` to `now()` and `edited_at` and `deleted_at` to null, so a
  client cannot backdate a comment or post one already edited or deleted.
- A comment counts as edited when any of `body`, `body_text`, or
  `body_schema_version` changes. The audit trigger then stores the old body
  as an `edit` revision, stamps `edited_at`, and logs `comment_edited`.

## Why only triggers write the log

An audit log a client can skip is not an audit log. Triggers fire for every
write path (the app, chat, a future API, the service role), so
`authenticated` has `SELECT` and nothing else on `activity_events`.

## Event kinds

| Kind | Status | Payload |
| --- | --- | --- |
| `comment_created` | Built | `{}` |
| `comment_edited` | Built | `{ "revision_id": uuid }` |
| `comment_deleted` | Built | `{ "revision_id": uuid }` |
| `case_created` | Planned (P5c.5) | `{}` |
| `case_status_changed` | Planned (P5c.5) | `{ "from": text, "to": text }` |
| `case_assigned` | Planned (P5c.3) | `{ "from_user_id": uuid, "to_user_id": uuid }` |
| `case_field_value_changed` | Planned (P5c.7) | `{ "attribute_id": uuid, "from": json, "to": json }` |
| `case_external_record` | Planned | `{ "provider": text, "external_id": text, "summary": text }` |

Adding a kind: add the enum value, write it from a trigger on the table that
changes, add a row component to `activityFeedItemRenderers`, and document
its payload here. Reactions never write events.

## History from connected services

External history arrives with `source = 'external'`, a null
`actor_user_id`, `occurred_at` set to the third party's timestamp, and an
`external_id` in the payload so re-imports are idempotent. The feed orders
by `occurred_at`, so pulled history lands where it happened, not where
Avandar learned of it.

## The feed

Code: `src/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/`.
`activityFeedItemRenderers` maps each kind to a row component, or to `null`
for kinds that change an existing row (an edit changes the comment card).
The feed query asks only for kinds with a row.

Reads go through `public.rpc_activity_events__get_case_page`, a
security-invoker SQL function, so the `activity_events` RLS policy decides
what each caller sees. It pages on the keyset
`(occurred_at, recorded_at, id)`, newest first, which
`idx_activity_events__individual_occurred` covers. The full keyset means
events that share a timestamp are never skipped or repeated across pages.
On the client, `ActivityEventClient.getCaseActivityPage` takes
`before: ActivityFeedCursor` (`undefined` for the first page).

Comments are addressable by id. The record route
(`src/routes/_auth/$workspaceSlug/individual-manager/$conceptId/$individualId.tsx`)
takes an optional `?comment=<id>` search param, and a malformed id is dropped
rather than failing the page. "Copy link to comment" builds that URL. The
record page passes the id to the feed as `highlightedCommentId`, and the feed
pages back (up to 10 pages) until it finds that comment, then scrolls to it
and highlights it.

## Rich text

`src/components/RichText/` holds one extension list
(`createRichTextExtensions`) used by both the composer and the static
renderer (`RichTextView`), so they cannot disagree. Documents are stored as
ProseMirror JSON with `body_schema_version`, validated by
`shared/models/RichTextDocument`.

Links are limited to `http`, `https`, and `mailto`. The model function
`isSafeLinkHref` in `shared/models/RichTextDocument/RichTextDocument.ts`
defines the rule, and the stored schema and the editor both use it. The
editor's `SafeLink` extension (`src/components/RichText/SafeLink/SafeLink.ts`)
adds `https://` to a bare domain and `mailto:` to a bare email address, and
refuses any other scheme, so the editor never makes a link the save would
reject.

## Posting an update once

An answer can get lost after the comment was stored, and the person then posts
the same text again. The draft therefore keeps its last attempt beside the
text: an intention (the operation ID and the comment ID) and the exact values
that were sent. It is stored before the request leaves.

- The same text is sent again with the same IDs and values, also after a reload,
  after typing and undoing, or after emptying the box and undoing. Other text
  is a new comment with new IDs.
- The server or the computer may answer that the comment ID exists already.
  `createRdbCrudClient` then reads that comment with the person's own access.
  If they can read it, the post succeeded. If not, the post fails and the text
  stays in the box.
- A deleted comment stays readable. If the person deleted the comment that an
  earlier send stored, the composer posts the text as a new comment with new
  IDs. It does not when this page already posted that comment from another box,
  because the deletion then came after the post, or when another box already
  posted the text again.
- The server can refuse an update: on the web at once, and for an update that
  this computer has saved when it is sent later. It repeats that answer for the
  same operation ID, so both report `operation_refused`. The composer then posts
  the text once more with new IDs, as it does for a deleted comment. If that one
  is refused too, the person is told and the text stays in the box. On the
  desktop the refused edit stays in the queue.
- An answer can get lost, or not hold the comment. Nobody then knows if the
  update was posted, so the message does not say that it was not.
- An update that still waits for the server, or for another edit that the server
  refused, counts as posted.
- An intention belongs to one text. The server refuses its operation ID with
  other content (`id_reused`), and so does the computer while it keeps that
  operation. After that the computer compares nothing, and the comment with that
  ID counts as posted. So other text always needs a new intention, as the
  composer gives it.
- A successful post ends the attempt. Emptying the box keeps it beside an empty
  document only while that box is open, so that undo can bring the text back.
  A box that opens on an empty document forgets both, so the same words written
  later are a new comment.
- An attempt can be sent from two boxes, when one is closed during its post and
  the case is opened again. `PostedCaseActivity` remembers what this page
  posted. The first answer empties an open box that still holds the text, unless
  that box is sending: then its own answer empties it. A later answer tells no
  other box, because the person can already have written the same words again,
  and a second send that fails shows no message.
- Two browser tabs that both had the draft open before its first post can still
  make two comments.

## Gadget references

A comment can reference a dashboard, a dashboard tile, a dataset, a map, a
case type, or another case, together called gadgets. The `@` menu searches
teammates and gadgets at once: gadgets come from `rpc_gadgets__search`, which
runs with the author's access. Enter inserts an inline link chip
(`gadgetLink`) and Shift+Enter an embed card (`gadgetEmbed`); in the editor
either can be switched to the other. Both nodes are in
`createRichTextExtensions` and `RichTextView`'s `nodeMapping`.

The stored document holds only `{ gadgetType, gadgetId, subId }`, never a
name, and `body_text` writes a gadget as `[noun]`. Each reader resolves a ref
through `GADGET_REGISTRY` with their own access, so a gadget they cannot open
shows as unavailable. `comments__sync_gadget_refs` mirrors references into
`comment_gadget_refs`, modeled on `comments__sync_mentions`. See
[gadgets.md](gadgets.md) for the gadget types, what is not a gadget, and how
to add one.

## Future work

- Notifications for mentions and activity (P5c.8), reading `comment_mentions`.
- A workspace-wide activity feed.
- Live updates with Supabase Realtime.
- The time of the latest activity as a record header fact.
- A notice when a linked comment is older than the 10 pages the feed will
  load to find it.
- Setting `deleted_at` from the server clock rather than the client.
- Links to a host and port without a scheme, such as `localhost:3000`.
- A viewer for a comment's earlier versions, readable by workspace admins.
- Admin moderation of other members' comments.
- Mentioning user groups.
- Queueing posts made while offline.
- Comments on dashboards, datasets, and maps (each adds a subject column).
