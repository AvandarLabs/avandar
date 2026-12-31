# Saving pages made in the new editor

<small>Prepared December 30, 2026</small>

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>205</td><td>Insertions (+)</td><td>21,887</td></tr>
> <tr><td>Added</td><td>119</td><td>Deletions (-)</td><td>4,285</td></tr>
> <tr><td>Deleted</td><td>7</td><td>Net change</td><td>+17,602</td></tr>
> </table>

</small>

## Decisions made for you

Made during planning and building so that work could continue. The owner has not
confirmed them.

### PX1. The author's own version after "Show their version" (2026-12-26)

**Question.** Two people edit one page. The second one to save is stopped and can
choose "Show their version" or "Keep mine as a copy". The spec says nothing is
dropped, but not what happens to the author's own version after "Show their
version".

**Chosen.** Their version is kept in memory, and a line at the top of the page says
so and offers "Keep mine as a copy". Closing the line or leaving the page asks
first: keep it as a copy, delete it, or stay. A second conflict never replaces a
version that is still held. Each has its own line.

| Also considered | Why not |
| --- | --- |
| Keep it in memory until the page is closed, without asking (recommended) | Closing the page would drop it without a word |
| Save it as a separate page every time | Fills the list with pages nobody asked for |
| Drop it after a confirmation | The spec says nothing is dropped |
| Keep it in the browser's storage, to survive a crash | Leaves private text behind on shared computers |

**Recommendation followed:** in part. The same idea, and it now asks before
anything is lost.

**Affects.** The message about a conflict, and what happens on leaving the page. A
crash of the browser still loses a held version.

**To change it.** Only the conflict message and the leave warning change. Nothing is
stored.

### PX2. Name of a copy, and where the author lands (2026-12-26)

**Question.** "Keep mine as a copy" makes a new private page. What is it called, and
does the author go to it?

**Chosen.** "`<title>` (copy)", translated, and the author moves to the copy, because
it holds the text they were working on. The title inside the page changes too, since
the name in the list follows it. A page without a title keeps its empty title. Two
pages may have the same name, as today.

| Also considered | Why not |
| --- | --- |
| "Copy of `<title>`", and the author stays on the original | Copies sort away from their originals, and the author is left in front of someone else's text |

**Recommendation followed:** yes.

**Affects.** Copies made after a conflict, and later "Make a copy" in the list.

**To change it.** One translated text and one step of navigation. Copies already made
keep their name.

**Later.** The page list (M15) shows the title of a page, not its name. From
then on a copy of a page without a title is called "Untitled page (copy)" in
both places (PX124).

### PX3. Save status on the desktop app (2026-12-26)

**Question.** Does the page bar on the desktop app say "Saved" or "Saved on this
computer"?

**Chosen.** "Saved on this computer", on the desktop only. Changes made there are not
sent to the workspace today, so "Saved" would let someone believe colleagues can see
them.

| Also considered | Why not |
| --- | --- |
| "Saved" everywhere | Says more than is true |

**Recommendation followed:** yes.

**Affects.** One extra text. It has to change when the desktop app learns to send
changes.

**To change it.** One text.

### PX26. Opening a page made by a newer version of the app (2026-12-26)

**Question.** A page saved by a newer version of the app "opens to read only".
What does someone see?

**Chosen.** Everything this version can read, with a locked note in place of
blocks it does not know, and an offer to reload. If the title, style or list of
blocks cannot be read, only the message. Such a page is never saved or published
from here.

**Why.** Someone who needs a number now can read it. Nothing can be damaged,
because nothing is written.

| Also considered | Why not |
| --- | --- |
| Always only the message | Hides a page that is mostly readable |

**Recommendation followed:** yes.

**Affects.** Reading a page returns the readable part as a best effort, marked
as not for saving.

**To change it.** Show only the message. Stored pages are not affected.

### PX63. Copying a page that only some people can open (2026-12-26)

**Question.** A page is limited to chosen people. One of them, who may edit it,
makes a copy. Who can open the copy?

**Chosen.** Only the person who made it, until they share it. The people the
original was shared with are not carried over, and workspace admins cannot open
it either. A copy of a page that is not limited starts like any new page: a
draft that is not published, which workspace admins can also open.

**Why.** Someone limited the page on purpose, and a copy holds the same content.
Under the other choice the limit is gone without a word: once the copy is
published to the workspace, every member who may read pages could open it. And
if the original is shared with nobody, workspace admins could open the copy of a
page they cannot open themselves.

| Also considered | Why not |
| --- | --- |
| The copy starts like every new page, which workspace admins can also open | Could open content to people the original keeps out |
| Copy the list of people as well | Shows an unfinished copy to others before its author has decided to |

**Recommendation followed:** yes, and settled what happens to pages that are not
limited.

**Affects.** The column in the list that says who can open a page shows this for
the copy.

**To change it.** One value in one database function. Copies already made keep
their setting.

### PX104. When the known faults of typing on a page are fixed (2026-12-26)

**Question.** Typing on a page (M05) has 13 known faults, listed in its pull
request: ten in undo, redo and the line that the plus opens, and three in lists.
From M08 on, pages are saved in the workspace, so a fault can reach a saved
page. When are they fixed?

**Chosen.** All 13 are fixed before anyone does real work in the new editor.
That is before the first test with people (S1), which begins with rebuilding a
real dashboard on staging. The work comes right after the first run (M01 to
M18), before anything else that the run leaves over. It has two parts: one for
undo and the plus, one for lists. M08 does not wait for it and does not contain
it. Until then the new editor stays off in production, as planned, and pages on
staging are for trying things out.

**Why.** Most of the faults need an unusual order of steps. Of the two, only one
leaves something out of the saved page without showing it: someone takes back
what they wrote, opens the plus on that line, types a search and presses redo.
The other leaves letters that people can see and delete. The most serious of the
13 is not one of the two: after certain edits, undo stops working until the page
is opened again. Ten of them are in the same code and have one repair, so
choosing two saves little. And the five people in the test can see the editor
for the first time only once. Faults that are already known should not decide
how it goes.

| Also considered | Why not |
| --- | --- |
| Fix the two before M08 is switched on (recommended) | Before the test, M08 is switched on only on staging, and every page in the new editor there was made to try it out |
| Fix them inside M08 | M08 is about saving. The repair is difficult and earlier attempts did not hold, so it could hold up M08 and everything that needs it |
| A pull request of its own during the first run | The owner asked that what a milestone leaves over is done after the run. They can bring it forward at any time |
| Only before production, after the test | Five people would meet faults that are already known. When a test fails, it takes five new people to repeat it |

**Recommendation followed:** in part, they are fixed before real work, but all
13 and before the test with people, not only two before M08.

**Affects.** The first test with people can start only when this work is done.
The pull request of M08 names the faults and does not repair them. No other
milestone waits.

**To change it.** The repair can be brought forward at any time, as a pull
request on top of M05: the planned repair keeps the names that other milestones
use. Or the test can start without it.

### PX119. Charts on a saved page without internet (2026-12-30)

**Question.** A page has to open without internet, as a dashboard does. The part
that loads data for charts, numbers and maps does not use the copy on this
computer yet, so without internet each of them says that it could not load. M08
saves pages, but it is built beside the charts and does not contain them. Where
is this repaired?

**Chosen.** **In M15, and M15 is not done without it.** Without internet, the
charts, numbers, maps and filters of a page that was opened before use what is
on this computer, as far as a dashboard can today, and ask no server. With
internet nothing changes, so deleted data and data that is not shared are still
noticed at once. M08 shows that a saved page with text opens without internet,
and says that charts follow in M15.

**Why.** The spec says: "Whatever a dashboard can do without internet today, a
page can do too." M15 writes "Offline ready" beside a page. That label would not
be true if the page opened and its charts stayed empty. M15 is built on both the
charts and the saved pages, and it is the milestone that is tried in the desktop
app.

| Also considered | Why not |
| --- | --- |
| In M08 (planned at first) | M08 does not contain the charts |
| In M13, the first milestone with both | M13 is about templates and page setup, and has no test without internet |
| After the first run | M15 would ship a label that is not true |

**Recommendation followed:** yes.

**Affects.** M15 gets one more change, in the file that loads data. Between M08
and M15, a saved page without internet shows its text, and its charts say that
they could not load.

**To change it.** Make it a change of its own on top of M13. Then the label for
pages with charts has to wait as well.

## 1. Purpose

Avandar's new page editor<sup> G10</sup> lets an author type a title and text on a page (a
dashboard<sup>G2</sup>, which the code now calls a data page), but typing alone does not put
that page in the workspace. A county health analyst
who writes a monthly report needs the words to still be there after closing the
tab. When the same report is open on a second computer, or a colleague edits it
at the same time, neither person's words may replace the other's without anyone
being told. This change stores those pages in the workspace as the author
types, behind the `enable-data-pages` feature flag.

This change:

- Stores the page an author is working on, and refuses a save if someone else, or another tab, has saved since that editor loaded it (§4).
- Saves a second after the last change and when the tab is hidden or closed, and shows whether the save arrived (§5).
- Keeps an author's text in the open tab when its save is refused as out of date, and offers to store it as a separate page (§6).
- Creates and opens these pages behind the flag, and screens that cannot open them offer a reload (§7).
- Opens and saves a page's text in the desktop app without internet, on that computer only (§8).

## 2. Background technical context

```text
shared/models/DataPage/
└── DataPageDocument/
supabase/schemas/
├── 10.data_pages.sql
└── 17.data_pages__publish_settings.sql
src/
├── clients/dataPages/
│   ├── DataPageClient/
│   └── drafts/                                (new)
└── views/
    ├── DataPageView/                          (changed)
    └── DataPagesApp/
        ├── DataPageEditorView/
        └── DataPageViewerView/                (changed)
apps/desktop/                                  (changed)
scripts/pwa/                                   (new)
```

<small>

| Unit | What it is |
| --- | --- |
| `DataPageDocument` | The format of a page made in the new editor<sup> G10</sup>. |
| `data_pages` | One row per dashboard<sup>G2</sup>: name, owner, publication state and today's editor<sup> G18</sup>'s content (`config`). |
| `data_pages__publish_settings` | The columns and rows an author chose to publish, per page. |
| `DataPageClient` | Reads and writes `data_pages`. The edit address<sup> G5</sup> loads pages with it. |
| `drafts` | Reads and writes drafts<sup>G3</sup>, on web or desktop, for `DataPageView` and the edit address<sup> G5</sup>. |
| `DataPageView` | The new page editor<sup> G10</sup>. |
| `DataPageEditorView` | Today's editor<sup> G18</sup>. It saves content to `config`. |
| `DataPageViewerView` | The screen for reading a dashboard<sup>G2</sup>. It draws `config`. |
| `apps/desktop` | The desktop app, with a local SQLite copy of workspace tables for offline reading. |
| `scripts/pwa` | The service worker rule for keeping a copy of each draft<sup>G3</sup> the web app reads. |

</small>

## 3. Shape of the solution

A page made in the new editor<sup> G10</sup> is one JSON document, with a `header` that holds
its title and a tree of blocks. It has a **draft<sup>G3</sup>**: one database row holding the
whole page as the author currently has it, plus a **revision<sup>G15</sup>**, a number that
starts at 1 and goes up by one with every save. An editor remembers the revision
it loaded. Each save sends the page together with that number, and the database
stores it only when the number still matches. A save from an older revision
changes nothing, and the editor that sent it stops saving and asks its author
what to do.

```mermaid
flowchart TD
  editor["Page editor on screen"] -->|"reports every change"| saver["Saver (new editor): waits one second, runs one save at a time"]
  saver -->|"page plus the revision it started from"| client["Draft client (code that reads and writes drafts): picks web or desktop"]
  client -->|"in the web app"| rpc["Database function rpc_data_pages__save_draft"]
  client -->|"in the desktop app"| sqlite["Transaction in the desktop's local SQLite database"]
  rpc --> table["data_pages__drafts in the workspace database: one row per page"]
  sqlite --> local["data_pages__drafts in the local database"]
```

> *The revision<sup>G15</sup> check happens where the row is written: in the workspace
> database for the web app, and in the local database for the desktop app.*

Until the page format and typing changes (PRs #391 and #393) are in the target
branch, the pull request's file list also shows them, and they have their own
walkthroughs.

## 4. The database stores a save only when it starts from the latest revision

This part of the change is where the guarantee against overwriting comes from. Everything
the app does about conflicts in sections 5 and 6 reacts to what the database
decides here.

### 4.1 A new-format page's content is a draft, stored in its own table

**File: `supabase/schemas/18.data_pages__drafts.sql`**

```sql
create table public.data_pages__drafts (
  -- The page. One draft per page.
  data_page_id uuid primary key references public.data_pages (id) on update cascade on delete cascade,
  -- The page's content, stored exactly as the app wrote it.
  document jsonb not null,
  -- Goes up by one with every save.
  revision bigint not null,
  -- What the page held before its first draft, when it held anything.
  original_config jsonb,
  -- Timestamp of the last save.
  updated_at timestamptz not null default now(),
  -- Who saved last.
  updated_by uuid references auth.users (id) on update cascade on delete set null
);
```

A page is in the new format<sup> G8</sup> exactly when it has a row here. The existing
`config` column of `data_pages` is what today's editor<sup> G18</sup> writes and today's viewer
reads, and a page made in the new editor<sup> G10</sup> leaves it as an empty object.

```mermaid
erDiagram
  data_pages ||--o| data_pages__drafts : "has, when new format"
  data_pages ||--o| data_pages__publish_settings : "has, when set"
  data_pages {
    uuid id
    text name
    jsonb config "empty for a new-format page"
  }
  data_pages__drafts {
    uuid data_page_id
    jsonb document
    bigint revision
    jsonb original_config
    uuid updated_by
  }
```

> *The draft<sup>G3</sup> has its own row, so its access rules are separate from the rules
> for reading the page.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **data_pages** | The table with one row per page. |
> | **data_pages__drafts** | The table that holds each new-format page's<sup> G8</sup> draft<sup>G3</sup>. |
> | **data_pages__publish_settings** | The table of the columns and rows an author chose to publish. |

Reading or writing a draft<sup>G3</sup> takes three checks at once: the account's role lets
it edit the page, the account may read the page, and the account owns the page,
manages the workspace's settings, or has the page shared with it. The third
check is `data_pages__auth_user_has_draft_grant`, and it is why a page that
anyone may view still has a draft only its editors can read.

The page's `name`, which the dashboard<sup>G2</sup> list shows, follows the draft's<sup>G3</sup> title
while the page is unpublished and no publish is under way. An empty title leaves
the name alone. After publishing starts, saving a draft no longer changes the
name, so people reading the published page do not see a title the author is
still working on.

### 4.2 A save names the revision it started from

**File: `supabase/schemas/50.rpc_data_pages__save_draft.sql`**

```sql {9}
create or replace function public.rpc_data_pages__save_draft (...) returns bigint ... as $$
begin
  ...
  if p_expected_revision = 0 then
    ...
  else
    update public.data_pages__drafts d
    set document = p_document, revision = d.revision + 1
    where d.data_page_id = p_data_page_id and d.revision = p_expected_revision
    returning d.revision into v_revision;
  end if;

  if v_revision is null then
    raise exception 'This page was changed by someone else'
      using errcode = 'check_violation', hint = 'stale_draft';
  end if;
  ...
```

The highlighted condition is the whole conflict rule. Two editors that both
loaded revision<sup>G15</sup> 3 each send `p_expected_revision = 3`. The first update moves
the row to 4. The second matches no row and raises `stale_draft`. This is
optimistic concurrency control: nobody takes a lock while editing, and the
conflict is detected when writing [1].

The function locks the `data_pages` row before it touches the draft<sup>G3</sup>, so a save and any other change to that page's row run one after the other. A trigger on the drafts
table enforces the same rule, a first row at revision<sup>G15</sup> 1 and each later one at
exactly the previous revision plus 1, for any write that does not go through
this function. The trigger also fills in `updated_by` and `updated_at`, so a
caller cannot choose them. If the save also has to change the page's name to match the title and that
fails, the draft write is rolled back with it.

### 4.3 Creating and copying a page each happen in one transaction

`rpc_data_pages__create` inserts the page with an empty `config` and its draft<sup>G3</sup>
at revision<sup>G15</sup> 1. `rpc_data_pages__create_copy` makes the separate page that keeps
a refused version (section 6): the caller owns it, it starts unpublished, and it
takes the source's description, restriction<sup>G14</sup> and publish settings<sup> G13</sup> but none of
its sharing. Either everything is stored or nothing is, so no failure leaves a
page without its content. The copy function locks the source page while it
works, then reads the source's publish settings in the same statement that
checks access.

### 4.4 A page with a draft rejects content written in today's dashboard format

A tab still running an older version of the app does not know about drafts<sup>G3</sup>. It could
write today's dashboard<sup>G2</sup> format, called the old format<sup> G18</sup> below, into `config` of a
page that now keeps its content in the draft, and the two would disagree.

**File: `supabase/schemas/18.data_pages__drafts.sql`**

```sql
create or replace function public.data_pages__keep_config_with_draft () returns trigger ... as $$
begin
  if new.config is distinct from old.config and
    new.config <> '{}'::jsonb and
    exists (select 1 from public.data_pages__drafts d where d.data_page_id = new.id) then
    raise exception 'This page is in a newer format'
      using errcode = 'check_violation', hint = 'data_page_has_draft';
  end if;
  return new;
end;
$$;
```

Emptying `config` stays possible. When a page that already has content in
`config` gets its first draft<sup>G3</sup>, the trigger in section 4.2 keeps that content in
`original_config`. No screen in this change gives an old page a draft: the
editor creates drafts only for pages it creates or copies.

## 5. The editor saves a second after the last change, and again when the tab is left

This part of the change saves the author's page under the database rule, without the
author having to do anything. It has a fixed delay, a status in the page bar<sup> G9</sup>, a way to get the
last words out of a closing tab, and a check for answers that never arrived.

### 5.1 One save runs at a time, and a failed one is retried

The saver<sup>G16</sup>, the part of the new editor<sup> G10</sup> that decides when to send the page, marks
the page changed on every edit and starts a one second timer.
When it fires, the saver reads the page from the editor and sends it. An edit
made while a save is on its way waits for that save to finish, so two saves
from one editor never compete for the same revision<sup>G15</sup>.

```mermaid
stateDiagram-v2
  [*] --> saved
  saved --> saving : the author changes the page
  saving --> saved : the database stored the next revision
  saving --> unsaved : failed<br/><br/>
  unsaved --> saving : retried
  saving --> stale : a newer revision exists
  saving --> refused : the account may no longer edit
  stale --> [*]
  refused --> [*]
```

> *`stale` and `refused` are final for this editor: it turns read-only and
> never saves over the page again.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **saved** | Everything on screen is stored. |
> | **saving** | A change is waiting for its timer or on its way. |
> | **unsaved** | The last save failed, and the change is still waiting. |
> | **stale<sup>G17</sup>** | Someone else, or another tab, saved first. |
> | **refused** | The account may no longer edit the page, or the page was deleted. A save refused only for being out of date is **stale<sup>G17</sup>**. |

A failed save is retried after 2, 5, 15 and then every 30 seconds, and at once
when the browser reports that it is back online. Before sending, the saver<sup>G16</sup>
checks that the app would be able to load the document again, and it does not
store one that fails that check.

The page bar<sup> G9</sup> shows the status. It reads **Saved** after a save. It changes to
**Saving** once a change has waited 400 milliseconds to be stored, which includes
the one second delay, so it appears during ordinary typing. It reads
**Not saved yet** with a **Try again** button after a failure, and in the web app
also while a change waits without a connection.

![Page bar reading Saved after a save](2026-12-30_m08-saved-pages-assets/01-page-bar-saved.png)

> *The status sits in the page bar<sup> G9</sup>, beside undo and redo.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The save status, reading **Saved**. |

![Page bar while offline, reading Not saved yet with a Try again button](2026-12-30_m08-saved-pages-assets/02-page-bar-not-saved.png)

> *Without a connection the status says the change is not stored yet, and the
> button's tooltip says why.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The status, **Not saved yet**. |
> | **B** | The **Try again** button, with its **No connection** tooltip showing. |

In the desktop app the status reads **Saved on this computer** in the same
place, because nobody else can see what was saved there (section 8). The desktop
app was not run when the captures were taken, so its status wording is not
pictured.

### 5.2 Hiding, closing or moving away from the editor saves the last change

An author can leave in three ways. When the tab is hidden, the saver<sup>G16</sup> saves at
once. When the tab is closed, an ordinary request would be cancelled with the
page, so the saver hands the request to the browser to finish on its own
(`fetch` with `keepalive`). When the author moves to another screen inside
Avandar, the browser reports neither, so the editor saves as it is removed from
the screen.

**File: `src/clients/dataPages/drafts/DataPageDraftClient/webDrafts.ts`**

```typescript {7,8}
function _handoffDraft(...): boolean {
  ...
    if (
      state.lastAccessToken === undefined ||
      state.currentAccountId === undefined ||
      ...
      state.pageAccounts.get(options.dataPageId) !== state.currentAccountId ||
      new Blob([body]).size > MAX_BYTES_WHILE_CLOSING
    ) {
      return false;
    }
```

Nothing can be waited for while a tab closes, so the draft client<sup> G4</sup>, the code that
sends drafts<sup>G3</sup>, uses only the sign-in token and account it already holds, and does
nothing when the browser is offline. The highlighted lines add two conditions:
the page must have been read or saved by the account that is still signed in,
and the body must be at most 60,000 bytes, because browsers cap the size of
requests that outlive their page. In a web browser, closing a tab with a change that is not
yet stored also brings up the browser's own confirmation question, whether or
not the handoff worked. The desktop app asks only when the handoff is not
possible.

The saver<sup>G16</sup> hands over only a change that follows a confirmed save. If a save is
already running or the last one failed, the revision<sup>G15</sup> to send is unknown, so the
browser's confirmation question is what protects the text.

### 5.3 A save whose answer was lost is not treated as a conflict

The database can store a save and the answer can still fail to reach the
browser, for example when a train enters a tunnel. The editor then holds the old
revision<sup>G15</sup>, and its next save is refused as stale<sup>G17</sup> although the newer revision is
its own.

The page store<sup> G11</sup>, the code between the saver<sup>G16</sup> and the draft client<sup> G4</sup>, therefore
remembers the content of every save it sent from the current revision<sup>G15</sup> without
getting an answer. When a save is refused as stale<sup>G17</sup>, it reads the stored draft<sup>G3</sup>
and decides:

```mermaid
flowchart TD
  refused["Save refused as out of date"] --> read["Read the stored draft"]
  read -->|"cannot read it, or it is not newer"| failed["Treat as a failed save and retry later"]
  read -->|"it is newer"| mine{"Exactly one revision ahead, saved by this account, and equal to a page sent without an answer?"}
  mine -->|"no"| conflict["A real conflict: stop saving"]
  mine -->|"yes, and equal to what was just sent"| done["Already stored: show Saved"]
  mine -->|"yes, but an earlier page"| again["Save again from the stored revision"]
```

> *The editor treats a newer revision<sup>G15</sup> as its own only when the content matches
> something it actually sent.*

**File: `src/views/DataPageView/storage/createWorkspaceDataPageStore/createWorkspaceDataPageStore.ts`**

```typescript {4,5,10}
async function _reconcileDraftSave(...): Promise<SaveDataPageResult> {
  ...
  if (
    stored.revision !== expectedRevision + 1 ||
    stored.updatedBy !== accountId
  ) {
    return { status: "stale", updatedBy: stored.updatedBy };
  }
  const storedHash = hashKey([stored.document]);
  if (!unconfirmed.has(storedHash)) {
    return { status: "stale", updatedBy: stored.updatedBy };
  }
  ...
}
```

A worked case: the editor loaded revision<sup>G15</sup> 4 and sends page A. The database
stores revision 5, and the answer is lost, so the page store<sup> G11</sup> records A as
unanswered and the status reads **Not saved yet**. The author types one more
sentence, and the retry sends page B from revision 4. It is refused. The stored
draft<sup>G3</sup> is at 5, which is 4 plus 1, was saved by this account, and equals A. The
page store saves B from revision 5, and it becomes revision 6. Had a second tab
stored page C as revision 5 instead, C would not be in the record, and the author
would get the conflict in section 6. The content check is what tells the two
tabs of one account apart.

The page store<sup> G11</sup> also saves only for the account that opened the editor. Once it
learns that another account has signed in, it stops saving for good.

## 6. An author whose save is refused keeps their version until they decide

When the database refuses a save as stale<sup>G17</sup>, the text on screen is the only copy
of that author's work. This part of the change keeps it until the author says what should
happen to it.

### 6.1 After a save is refused as out of date, the editor turns read-only and offers two choices

The editor turns read-only and shows a band<sup>G1</sup> saying whether the change came
from the same account or someone else.

![Band offering Show their version and Keep mine as a copy](2026-12-30_m08-saved-pages-assets/04-conflict-band.png)

> *Nothing on screen has been replaced yet: the author's last sentence is still
> there.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | **Show their version** loads the stored page and keeps the author's version aside. |
> | **B** | **Keep mine as a copy** stores the author's version as a separate page and opens it. |

The version set aside, called the held version<sup> G6</sup>, lives in the tab's memory. It is
not written to the browser's storage and is lost when the page is closed, which
is why leaving asks first (section 6.2). After **Show their version**, a line
above the page still offers **Keep mine as a copy**, with a button that closes
the author's version.

![Line above the newer page offering to keep the author's version](2026-12-30_m08-saved-pages-assets/05-held-version-line.png)

> *The stored page is on screen and the author's version is still available.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | **Keep mine as a copy**. |
> | **B** | The **Close my version** button, which asks before deleting it. |

**Close my version** opens the same **Keep your version?** dialog that section
6.2 pictures, and deleting takes a second click there, on
**Delete my version**.

A second conflict adds a second held version<sup> G6</sup>. It never replaces the first.
`DataPageView`, the component around the editor, keeps the held versions and the
leave questions, so reloading the editor with the stored page loses neither.

```mermaid
stateDiagram-v2
  state "Shown in the editor" as shown
  state "Set aside in memory" as aside
  state "Stored as a separate page" as copied
  state "Deleted" as deleted
  [*] --> shown : a save is refused as out of date
  shown --> aside : Show their version
  shown --> copied : Keep mine as a copy
  aside --> copied : Keep mine as a copy
  shown --> deleted : Delete my version
  aside --> deleted : Delete my version
```

> *While the page stays open, a held version<sup> G6</sup> leaves memory only when a copy is
> stored or the author deletes it.*

The copy's name and title are the title in the author's version with "(copy)"
added, except that an untitled version keeps an empty title and is named
"Untitled page (copy)". Keeping a version from the band<sup>G1</sup> or the line
opens the copy, which links back to the original.

![Message on a new copy, with a link to the original](2026-12-30_m08-saved-pages-assets/08-this-is-your-copy.png)

> *The author lands on their copy and can return to the original.*

A copy that fails to be made leaves the
held version<sup> G6</sup> where it was, and the message says what to do next.

![Line under the held-version line saying the copy could not be confirmed](2026-12-30_m08-saved-pages-assets/15-copy-failed.png)

> *The held version<sup> G6</sup> is still offered, and the message asks the author to check
> the dashboard<sup>G2</sup> list before trying again.*

### 6.2 Leaving the page or signing out asks about unsaved work first

When the author moves to another screen, the app waits for the current save to
finish, for at most two seconds. If the save cannot be confirmed, the author
chooses whether to leave.

![Dialog saying the last save could not be confirmed, with Stay and Leave anyway](2026-12-30_m08-saved-pages-assets/03-leave-unsaved-dialog.png)

> *The author is told that leaving may lose the last changes.*

If there is a held version<sup> G6</sup>, the app asks about it before it waits for the save,
and again afterwards in case that final save found another conflict.

![Dialog asking whether to keep the held version](2026-12-30_m08-saved-pages-assets/06-keep-version-dialog.png)

> *The choices are to keep the version as a copy, delete it, or stay on the
> page. **Close my version** opens this dialog too.*

Keeping a copy from this dialog continues to where the author was going and
shows a link to the copy.

![Message saying the version is saved as County report (copy), with a link](2026-12-30_m08-saved-pages-assets/07-copy-saved-message.png)

> *The link opens the copy later.*

Signing out from the sidebar runs the same questions before the session ends.
Two other things could rebuild the editor and lose held versions<sup> G6</sup> and unsaved
text, and neither does: the app renewing the sign-in of the same account, and a
change of the workspace's language.

## 7. New-format pages are created and opened only behind `enable-data-pages`

This part of the change connects the saving described above to the screens that create
and open pages. With the flag off, the
dashboard<sup>G2</sup> list creates pages for today's editor<sup> G18</sup> as before.

### 7.1 Creating a dashboard stores its first draft

With the flag on, **Create a dashboard<sup>G2</sup>** stores a page and its first, empty
draft<sup>G3</sup> (in the web app through `rpc_data_pages__create`) and opens the new page with the cursor in its title. If the
request's answer never arrives, the message asks the author to look at the list
before trying again, because the page may exist.

![Message saying the dashboard may or may not have been created](2026-12-30_m08-saved-pages-assets/13-create-not-confirmed.png)

> *Retrying without checking could create the page twice.*

### 7.2 The edit address picks which editor to show

```mermaid
%%{init: {'flowchart': {'rankSpacing': 20, 'nodeSpacing': 15, 'wrappingWidth': 130}}}%%
flowchart TD
  open["Open a page's edit address"] --> access{"May this account edit the page?"}
  access -->|"no"| preview["Redirect to the preview page"]
  access -->|"no, with the flag on, in the desktop app with a copy of the draft"| denied["Access-denied screen"]
  access -->|"yes"| draft{"Flag on and the page has a draft?"}
  draft -->|"yes"| saved["New editor, saving to the workspace"]
  draft -->|"no"| old{"Is it a page in today's format?"}
  old -->|"yes"| legacy["Today's editor"]
  old -->|"no"| reload["Reload to open this page"]
```

> *A new-format page<sup> G8</sup> never reaches today's editor<sup> G18</sup>, with the flag on or off.*

The new editor<sup> G10</sup>'s code is loaded only when a saved page<sup> G8</sup> is opened.

### 7.3 With the flag on, an author can open the editor without a connection

`canEditSavedDataPage` answers the diagram's first question, whether this account
may edit the page. It asks the database. For a draft<sup>G3</sup> that the desktop app copied
from the workspace, the database must also pass the other two checks from
section 4.1: the account may read the page, and it has a draft grant (it owns
the page, manages the workspace's settings, or has the page shared with it).

| Situation | Result |
| --- | --- |
| The database says the account may edit | The editor opens. |
| The database says it may not | The preview page<sup> G12</sup>, or an access-denied screen for a draft<sup>G3</sup> already on this desktop. The refusal is remembered for this account and page. |
| The database cannot be reached | The editor opens when a stored copy of the draft<sup>G3</sup> is available and no refusal is remembered. |
| The desktop app created the page on this computer under this account | The editor opens. |
| The signed-in account changes during the check | The check fails. |

The remembered refusal holds an account id, a page id and a random token, no
page content. It is kept in the browser's local storage. A later allowed answer
from the database, in the web app or for a draft<sup>G3</sup> already on the desktop,
cancels it by recording that token as allowed. The refusal itself is not deleted.

![Screen titled You need access, asking the person to get the dashboard shared](2026-12-30_m08-saved-pages-assets/16-access-denied.png)

> *The desktop app shows this in place of the editor. The image is the web app at
> a page's `/d/` link, which shows the same text with a sign-in button below
> it.*

### 7.4 When a screen cannot show or change a page, it says what to do

Today's viewer<sup> G18</sup>, and today's editor, cannot draw a new-format page<sup> G8</sup>. They show a
reload screen, because a newer copy of the app may be able to.

![Screen titled Reload to open this page, with a Reload button](2026-12-30_m08-saved-pages-assets/09-reload-to-open.png)

> *The viewer shows this for every new-format page<sup> G8</sup>.*

The reload button reloads only when the server can be reached, and first
discards the browser's cached copy of the app. If the page still cannot be opened after a reload,
the screen tells the person to ask their workspace admin.

A draft<sup>G3</sup> written by a newer version of the page format opens read-only, so its
text can still be read.

![Read-only page with a line saying it was made with a newer version](2026-12-30_m08-saved-pages-assets/10-newer-page-read-only.png)

> *The **Reload to edit** button fetches a version of the app that may be able
> to change the page.*

A draft<sup>G3</sup> that cannot be read at all is left untouched, and the screen names the
page and whom to contact.

![Screen saying the page cannot be opened because it is damaged](2026-12-30_m08-saved-pages-assets/11-damaged-page.png)

> *Nothing is written over a page that could not be read.*

When the database refuses a save because the account may no longer edit the
page, or the page was deleted, the editor turns read-only and keeps the text on
screen so it can be copied.

![Band saying the dashboard can no longer be edited](2026-12-30_m08-saved-pages-assets/12-no-longer-editable.png)

> *The band<sup>G1</sup> says why, what to copy, and whom to ask.*

### 7.5 Tools that write today's format skip new-format pages

The assistant's page tools, **Save to dashboard<sup>G2</sup>** in the Data Explorer and
adding a map to a dashboard all write today's format<sup> G18</sup>. They leave new-format
pages<sup> G8</sup> out of what they list, and the assistant also refuses one named directly. The database rule
in section 4.4 still refuses the write from a tab that does not know to do this.

## 8. A page's text opens without internet, and the desktop app also saves it without internet

This part of the change is independent of the conflict handling. It covers reading a draft<sup>G3</sup>
when the server cannot be reached, and what the desktop app stores. Charts,
numbers and maps without internet are not part of it.

### 8.1 The web app keeps a copy of each draft it reads, per account

The service worker, a script of the web app that stays in the browser and can
answer requests when the network cannot, asks the network for a draft<sup>G3</sup> first and
falls back to its stored copy. The stored copy is filed under the account id in the request's token, so
one account never receives what another read in the same browser.

**File: `scripts/pwa/makeDraftRuntimeCachingFromSupabaseApiUrl/makeDraftRuntimeCachingFromSupabaseApiUrl.ts`**

```typescript {5,6}
const draftCachePlugin = {
  ...
  cacheWillUpdate: async ({ response, state }): Promise<Response | null> => {
    ...
    return typeof state?.draftAccountId === "string" &&
      [200, 401, 403, 404].includes(response.status)
      ? response
      : null;
  },
  ...
};
```

A refusal received online is stored too, and replaces an older readable copy.
The cache keeps at most 100 entries for seven days, and signing out deletes it.
Saving still needs a connection in the web app: offline changes wait in the open
tab and are retried.

### 8.2 The desktop app saves into its local database, and the save stays there

The desktop app keeps a local SQLite copy of workspace tables, now including
drafts<sup>G3</sup>. It fills the drafts table from the workspace when that table is empty.
After that, an editor reads and writes only the local row, and nothing uploads
it, which is why the status says **Saved on this computer**. Creating a page on
the desktop likewise creates it on that computer only, and keeping a version as
a copy is not available there. Filling a table once and uploading nothing is also
how the desktop app treats its other copied tables, apart from the two that hold
datasets' location settings and found locations, which it fetches again at each
sign-in.

A local save makes the same check as the database function, as one transaction
in which each statement runs only if the one before it changed a row.

**File: `src/clients/dataPages/drafts/DataPageDraftClient/DesktopDraftWrites.ts`**

```typescript {9}
function _makeSaveTransaction(...) {
  ...
  return {
    statements: [
      _makeOwnerGuard(options.accountId),
      ...
        : {
            sql: `update "data_pages__drafts" set "document" = ?, "revision" = "revision" + 1, "updated_at" = ?, "updated_by" = ?
          where changes() = 1 and "data_page_id" = ? and "revision" = ?`,
            ...
          },
      ...
    ],
  };
}
```

The first statement checks that the local drafts<sup>G3</sup> belong to the signed-in
account. When a different account signs in on that computer, the desktop app
deletes the local drafts and its record of pages created there before showing
the session, including edits that exist nowhere else. The `data_pages` rows stay.
A page created on that computer therefore can no longer be opened, even after its
creator signs in again. A page from the workspace gets the workspace's draft back,
without those edits, at a later online sign-in that finds the drafts table empty.

## 9. Interface changes

| What a person sees | Where it is shown |
| --- | --- |
| Save status and **Try again** in the page bar<sup> G9</sup> | §5.1 |
| Conflict band<sup>G1</sup>, held-version line<sup> G7</sup> and copy messages | §6.1 |
| Questions before leaving or signing out | §6.2 |
| Message when creating a dashboard<sup>G2</sup> is not confirmed | §7.1 |
| Reload, read-only, damaged-page and no-longer-editable screens | §7.4 |

## 10. Decisions

- **A new-format page<sup> G8</sup> is stored in its own table, not in the column today's
  dashboard<sup>G2</sup> editor writes.** Writing it
  into `config` was rejected because today's viewer<sup> G18</sup> and editor read `config`,
  and the draft<sup>G3</sup> has a narrower audience than the page. Needing one value to be
  both the draft and what readers see would reverse it.
- **A save is accepted only from the latest revision<sup>G15</sup>, with no editing lock.**
  Letting the last save win would replace a colleague's words silently, and a
  lock would block editing while a forgotten tab holds it. Editing by several
  people at once in one page would call for a different design.
- **Text whose save was refused as out of date is kept only in the open tab
  until the author decides.** Storing it as a page every time,
  dropping it after a confirmation, and keeping it in browser storage were
  rejected in `docs/specs/2026-12-25-data-pages-design.md` (PX1): the first
  fills the list with pages nobody asked for, the second drops text that the spec
  says is never dropped, and the third leaves private text on shared computers. Reports
  of closed tabs losing wanted versions would reverse it.
- **A kept copy is named after the original with "(copy)" added.** The name
  "Copy of" followed by the original's name was rejected because it sorts away
  from its original (PX2 in the same spec). The dashboard<sup>G2</sup> list currently puts the
  reader's own pages first, each group ordered by latest change, so the name does
  not affect the order there. If no list of pages ever sorts by name, that
  reason no longer applies.
- **The desktop status says "Saved on this computer".** "Saved" would claim that
  colleagues can see the change (PX3). Uploading desktop edits would reverse it.
- **The desktop app deletes its local drafts<sup>G3</sup> when a different account signs
  in.** It also deletes its record of the pages created on that computer. Keeping
  each account's drafts was rejected, because the next account must not be able
  to open the previous person's unpublished pages. The same account keeps its
  local edits. If the desktop app could keep each account's drafts where no other
  account can open them, keeping them would be the better choice.
- **A kept copy stays limited if the original was limited, and is shared with
  nobody.** Copying
  the list of people as well was rejected because it would show them an unfinished
  copy before its author decides to share it (PX63, which covers restricted pages).
  If authors expected a copy to be shared with the same people as soon as it is
  made, copying the list would be the better choice.
- **Offline reading in the web app uses the service worker's cache.** A second
  browser database for drafts<sup>G3</sup> was not built. No reason is recorded beyond the
  cache already being scoped to the account, and a need to save offline and
  upload later would reverse it.
- **A save waits one second, and retries back off to 30 seconds.** The delay is
  set by the spec. The retry intervals are short at first for a brief fault and
  longer for a lost signal; no measurement behind the values is recorded, and no
  rejected alternative to the delay or the intervals is recorded. If brief faults
  turned out to be rare, the short first retries would have no purpose.
- **The automated test of undoing the rename from dashboards<sup>G2</sup> to data pages is
  removed.** `docs/architecture/data-pages-rename-runbook.md` says the rename
  can no longer be undone once a later migration changes a table or function
  that undoing it would restore; after that, problems are fixed by further
  changes. The drafts<sup>G3</sup> migration adds a trigger to `data_pages`, which is such a
  change, so the test is removed. Keeping it was the alternative. The test would
  stay if no later migration had changed a table or function that undoing the
  rename restores, because the rename could then still be undone.
  `docs/specs/2026-12-25-data-pages-design.md` releases new-format pages<sup> G8</sup> after
  the rename has been released.

## 11. Deliberately not handled

- Old-format<sup>G18</sup> pages are not converted to the new format<sup> G8</sup>.
- Desktop edits and desktop-created pages are not uploaded, and drafts<sup>G3</sup> changed
  in the workspace are not fetched again while the local drafts table holds rows.
- The web app does not save while offline: changes wait in the open tab.
- Publishing, sharing and deleting from the new editor<sup> G10</sup> are later work.
- The dashboard<sup>G2</sup> list does not read drafts<sup>G3</sup>, so it shows no draft save date, and
  after publishing starts it does not show a newer draft title.
- Charts, numbers and maps on a page without internet are later work.
- Two people do not see each other's typing as it happens.

## 12. Open questions

There are no open questions for the reviewer.

## 13. Sources

[1] H. T. Kung and J. T. Robinson, "On optimistic methods for concurrency
    control," *ACM Trans. Database Syst.*, vol. 6, no. 2, pp. 213-226, 1981.
    https://doi.org/10.1145/319566.319567

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. Confirm `ava supabase status` names this worktree's own project, running
   `ava supabase switch` first if it does not. Then rebuild the database. The
   seed data is enough.

   ```bash
   pnpm db:reset
   ```

2. Start the app with the flag on. `pnpm dev` stops whatever is using its port,
   so first run `ava supabase status`, read the port on its
   `Dev server (pnpm dev)` line, and check that nothing you need is using it.

   ```bash
   VITE_FEATURE_FLAGS=enable-data-pages pnpm dev
   ```

3. Sign in with the seed user defined in `seed/SeedData.ts`. If **Select your
   plan** appears, pick a plan.
4. Click **Dashboards<sup>G2</sup>**, then **Create a dashboard**. Type a title, press Enter,
   and type a sentence. The page bar<sup> G9</sup> reads **Saved**.
5. Reload the tab. The title and sentence are still there.
6. Type a few words and close the tab at once. If the browser asks whether to
   leave, leave. Open the page again. The words are there.
7. Set the network to offline in the browser's developer tools and type. The bar
   reads **Not saved yet**. Click **Home**, then **Stay**. Go back online and
   wait for **Saved**.
8. Open the page in a second tab. Type in the first tab and wait for **Saved**,
   then type in the second. Click **Show their version** on the band<sup>G1</sup>.
9. Click **Home**. **Keep your version?** appears. Click **Keep mine as a copy**,
   then follow the link in the message. The copy holds the second tab's text.
10. Open the page in the second tab again. Type in the first tab, wait for
    **Saved**, type in the second, and click **Keep mine as a copy** on the
    band<sup>G1</sup>. The copy opens with **This is your copy**.
11. Stop the app and start it again with `enable-data-pages` not in
    `VITE_FEATURE_FLAGS`. The page you made shows **Reload to open this page**.

    ```bash
    pnpm dev
    ```

12. For the desktop, run the app, create a dashboard<sup>G2</sup>, disconnect, and type. The
    bar reads **Saved on this computer**. Quit and reopen offline: the text is
    there.

    ```bash
    VITE_FEATURE_FLAGS=enable-data-pages pnpm dev:desktop
    ```

13. Stop the app and run the database tests. They pass with no failed
    assertions.

    ```bash
    pnpm test:db
    ```

14. Run the browser scenarios for saving.

    ```bash
    pnpm test:e2e data-page-saving.spec.ts
    ```

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Band | A strip across the top of the page editor<sup> G10</sup> that tells the author something needs their attention. When there is a choice to make, it has the buttons for it. |
| **G2** Dashboard (data page) | A page in a workspace that holds text, charts and maps. This document also calls it a page. |
| **G3** Draft | The stored copy of a new-format page<sup> G8</sup> as its authors currently have it, separate from what readers of a published page see. |
| **G4** Draft client | The code that reads and writes drafts<sup>G3</sup>, using the workspace database in the web app and the local database in the desktop app. |
| **G5** Edit address | The web address that opens a dashboard<sup>G2</sup> for editing. |
| **G6** Held version | An author's text whose save was refused as out of date, kept in the open tab until the author stores it as a copy or deletes it. |
| **G7** Held-version line | The line above the page that reminds the author a held version<sup> G6</sup> exists and offers to keep or delete it. |
| **G8** New-format page (new format, saved page) | A dashboard<sup>G2</sup> made in the new page editor<sup> G10</sup>, whose content is kept in a draft<sup>G3</sup>. |
| **G9** Page bar | The bar above the page in the new editor<sup> G10</sup>, holding undo, redo and the save status. |
| **G10** Page editor (new editor) | The new screen where an author types a title and text directly on a page. |
| **G11** Page store | The code that sends one open page to the draft client<sup> G4</sup> and works out what each answer means. |
| **G12** Preview page | The screen at a dashboard's<sup>G2</sup> preview address, which shows it for reading rather than editing. |
| **G13** Publish settings | The author's choice of which columns and rows of each dataset on a page are published with it. |
| **G14** Restriction | A dashboard<sup>G2</sup> setting under which role-based access no longer applies to it, while sharing it still does. |
| **G15** Revision | A number on a draft<sup>G3</sup> that starts at 1 and goes up by one with every save. |
| **G16** Saver | The part of the new editor<sup> G10</sup> that decides when to send the page to be stored, and retries when that fails. |
| **G17** Stale | Out of date: someone else, or another tab, stored a newer revision<sup>G15</sup> after this editor loaded the page. |
| **G18** Today's format (today's editor, today's viewer, old-format, old format) | The way dashboards<sup>G2</sup> made before the new editor<sup> G10</sup> are stored, and the screens that edit and show them. |

</small>
