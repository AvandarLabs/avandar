# Data page setup and templates

<small>Prepared January 1, 2027</small>

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>510</td><td>Insertions (+)</td><td>54,256</td></tr>
> <tr><td>Added</td><td>340</td><td>Deletions (-)</td><td>5,500</td></tr>
> <tr><td>Deleted</td><td>12</td><td>Net change</td><td>+48,756</td></tr>
> </table>

</small>

## 1. Purpose

An author preparing a donor report or an article had to build the page one block at a time. A text-heavy page and a dashboard began with the same controls for their layout and header, and canvas<sup>G2</sup> areas needed a way to accept pictures directly. Authors can now start with a structure suited to the job and adjust it as they write.

This change:

- Stores a page type<sup> G7</sup> that follows the page through saving, reopening, copying and undo (§4).
- Offers five starting templates<sup>G11</sup> with editable text prompts and spaces for data (§5).
- Adds live page setup for width, colors, headings, the cover, logo, subtitle and byline<sup>G1</sup>, and lets supported blocks extend past the text (§6).
- Lets authors drop or paste pictures into empty cover and logo spots and add pictures to canvas<sup>G2</sup> areas (§7).

## Decisions made for you

Made during planning and building so that work could continue. The owner has not
confirmed them.

### PX4. Adding a cover or logo before Page setup exists (2026-12-26)

**Question.** Covers and logos arrived in an earlier pull request (the pictures change), before Page
setup had switches for them. How were they added until now?

**Chosen.** With two temporary buttons above the title. This pull request removes the
buttons, because Page setup takes over, and keeps every cover and logo already added.

| Also considered | Why not |
| --- | --- |
| Not possible until this pull request | The pictures change could not show that covers and logos work |

**Recommendation followed:** yes.

**Affects.** Two texts and their translations are removed here.

**To change it.** Keep the buttons beside the switches in Page setup.

### PX7. Author and date in templates (2026-12-26)

**Question.** An article and a donor report start with an author and a date. Are these
empty, or filled in?

**Chosen.** Both are empty spots. The author spot offers the person's own name and the
date spot offers today, each with one click. Readers never see an empty spot.

| Also considered | Why not |
| --- | --- |
| Filled in from the start | A wrong name or date looks finished, so nobody checks it before publishing |

**Recommendation followed:** yes.

**Affects.** The line with author and date under the title.

**To change it.** The templates write both values from the start.

### PX8. Where the type of a page is seen and changed (2026-12-26)

**Question.** Every page has a type, such as Dashboard or Article. Is it shown and
changed only in the list of pages, or also in Page setup?

**Chosen.** Only in the list, which arrives in the page-list release. The type is a label for lists and
filtering. Beside the page width it would look as if it changed the page. Until the page-list release it
changes only by choosing a template or undoing one.

| Also considered | Why not |
| --- | --- |
| In the list and in Page setup | Two places for one label, and one of them misleading |

**Recommendation followed:** yes.

**Affects.** Page setup has no choice of type.

**To change it.** Add one choice to Page setup.

### PX10. The name of the type `blank` (2026-12-26)

**Question.** A page that was not started from another template has the type `blank`.
Do people read "Page" or "Blank"?

**Chosen.** "Blank", the same word as the template. In the list it always stands with
the word "Type", so that a finished page does not look as if it were empty.

| Also considered | Why not |
| --- | --- |
| "Page" (recommended) | Everything in the list is a page, so a filter called "Page" could mean all of them. The approved design calls this type "Blank" |
| No label for these pages | The filter would still need a name for them |

**Recommendation followed:** no. The recommendation wanted to avoid "Blank" on a page
that is full. The word "Type" beside it answers most of that.

**Affects.** One name per type, used by the template choice, the list and the filter.

**To change it.** One translated text. The stored value stays `blank`.

### PX65. "Wider than the text" in the block menu (2026-12-26)

**Question.** On a narrow page, a chart, picture, row or canvas area can be
wider than the text. Is that one entry in the block's menu that is on or off, or
an entry whose words change?

**Chosen.** One entry, "Wider than the text", that shows whether it is on.
Pressing it turns it on or off, the menu stays open, and each press is one undo.
Its words never change, and screen readers hear whether it is checked. It is
there only on a narrow page, and only for blocks that can be wider.

**Why.** The approved interaction design calls it a switch, and the approved
prototype shows it as one in this same menu. A switch shows how the block is set
now. An entry that changes its words shows only what would happen next, so the
person has to work out the rest.

| Also considered | Why not |
| --- | --- |
| Two entries, one at a time, with different words (planned at first) | Differs from the approved design, and hides how the block is set now |

**Recommendation followed:** no. The approved design already answers this.

**Affects.** The block menu can now show an entry that is on or off, which later
entries can use too. One text less to translate.

**To change it.** Give the entry a second text and leave out the mark. Saved
pages are not affected.

### PX66. The end of the Dashboard template (2026-12-26)

**Question.** The Dashboard template is four numbers, a chart and a map, and two
charts. Does it also end with an empty line to write in?

**Chosen.** No. The template has exactly the blocks in the design. To write
below the charts, someone clicks there or goes there with the keyboard, and a
line appears.

**Why.** Every page that ends with a chart needs a way to write below it, and
the editor already has one: a click under the last block starts a new line. An
empty line in one template would help only there, and only until someone deletes
it. Readers would get a blank line at the end of the page.

| Also considered | Why not |
| --- | --- |
| An empty line at the end (planned at first) | Not in the approved design, and solves for one template what the editor solves for every page |
| A line with a hint, such as "Say what these numbers mean" | The approved design gives this template no text |

**Recommendation followed:** no. The approved design lists the blocks, and the
editor already has a way to write below them.

**Affects.** Only the Dashboard template.

**To change it.** One line in the template.

### PX94. The type of a page while it is being published (2026-12-26)

**Question.** Choosing a template also gives the page its type, such as "Donor
report", and both are stored together. What if someone else is publishing the
page at that moment? A publish stops when the page's entry changes in between.

**Chosen.** The text is stored, the type is not, and the publish goes through.
The page keeps the type it had until someone sets it in the list of pages, or
until a template is chosen or undone again. In the list, changing the type of a
page that is being published is refused with a short message, "This page is
being published. Try again when that is done.", so that it does not stop the
publish either.

**Why.** The type is only a label for the list. A publish that stops has to be
started again, by someone who did nothing wrong. The page's name is left alone
in the same way. It should hardly ever happen in the editor: only an empty page
can be started from a template, so someone else would have to be publishing an
empty page. In the list, someone asks for exactly this change, so it must not
get lost without a word.

| Also considered | Why not |
| --- | --- |
| Store the type and let the publish stop | A label would make someone else's publish fail |
| Keep sending the type until it is stored | An extra check after each choice of a template, for something that should hardly ever happen and can be put right in the list |

**Recommendation followed:** yes, and added the same rule for the list.

**Affects.** In that rare case the list shows "Blank" for a page that was
started from a template, until someone changes it.

**To change it.** Leave out one condition in each of the two places. The type is
then always stored, and a publish at that moment stops.

### PX105. Undo in the lines and charts of a template (2026-12-26)

**Question.** A template is mostly blank lines with a hint, such as "One
sentence in their own words", and charts that are not set up yet. Someone writes
in such a line or changes a chart, opens and closes the plus of the block above,
and presses undo. Today the hint does not come back, and neither does the
chart's earlier setting. Is that fixed before people see the templates?

**Chosen.** Yes, in this pull request (the page setup and templates change), for the two things a template
leaves to fill in: the hint of a line, and the settings of a chart, map or
number. Undo and redo bring both back, also when the plus was opened in between.
Three tests show it: a line below a text, a line below a chart, and a chart
below a text. Nothing else about the plus changes here.

**Why.** Templates are what makes people meet this often. The repair is small:
The side-by-side layout work has a way of changing a block that undo cannot lose, used for heights and
widths, and these two now use it as well. That is one line in each of two files.
It also works for a line right below a chart, where the repair planned for the
plus would not help.

| Also considered | Why not |
| --- | --- |
| Leave it to the repair that follows the first run (PX104) | It would come in time, but it does not reach a line below a chart, and these two lines are simpler than one more part in a difficult repair |
| The whole repair of the plus in the page setup and templates change | Much larger, and not about templates |
| In the gadget work, where charts get their settings | The gadget work is built without the side-by-side layout work, which brings the way that undo cannot lose |

**Recommendation followed:** yes, and it says where.

**Affects.** Two editor files that the page setup and templates change would not change otherwise. Undo of a
chart's settings gets better on every page, not only on those from a template.

**To change it.** Leave this step out. The fault is then repaired with the
others (PX104), and the line below a chart needs its own repair there.

## 2. Background technical context

```text
shared/models/DataPage/
└── DataPageDocument/
src/clients/dataPages/
└── DataPageClient/
src/views/DataPageView/                              (changed)
├── document/DataPageEditorAdapter/
├── document/createDataPageNodes.ts                 (changed)
├── editor/dataPageAttributes.ts                    (changed)
├── page/DataPageEditor.tsx                         (changed)
├── layout/CanvasItems/                             (changed)
├── pictures/PictureUploads/                        (new)
└── storage/createWorkspaceDataPageStore/           (new)
supabase/schemas/
├── 10.data_pages.sql                               (changed)
├── 18.data_pages__drafts.sql                       (new)
└── 50.rpc_data_pages__save_draft.sql               (new)
```

<small>

| Unit | What it is |
| --- | --- |
| `DataPageDocument` | The saved format for a page's header, body, layout and blocks. The editor converts it to and from its live document. |
| `DataPageClient` | Reads page records. If the paired draft<sup>G4</sup> read throws a `TypeError`, as it can on an offline cache miss, the workspace store uses it to look up the type separately. |
| `DataPageView` | The page editing view, including its editor, setup controls and picture interactions. |
| `DataPageEditorAdapter` | Converts between the saved page document and the editor's document. |
| `createDataPageNodes`, `dataPageAttributes` | Define and edit root fields such as page type<sup> G7</sup>. Editor transactions make these fields undoable. |
| `DataPageEditor` | Hosts the live page editor and sends its changes to the draft<sup>G4</sup> saver. |
| `CanvasItems` | Places and sizes the items inside a canvas<sup>G2</sup> area. Picture insertion uses it to find a box for each file. |
| `PictureUploads` | Queues files for the open editor. Saved picture references come from completed uploads. |
| `createWorkspaceDataPageStore` | Coordinates loading and saving a workspace page, including retries after an uncertain save. |
| `10.data_pages.sql` | Defines the page row, which holds the page's type. |
| `18.data_pages__drafts.sql` | Defines the draft<sup>G4</sup> row, which holds the editable document and revision<sup>G9</sup>. |
| `50.rpc_data_pages__save_draft.sql` | Defines the web save operation for a draft<sup>G4</sup> and any page type<sup> G7</sup> change. |

</small>

## 3. Shape of the solution

Page setup and the template<sup>G11</sup> chooser both edit the live document. The chooser can also change the page's type. Saving reads the editor's document and type together, then submits them to the workspace store. Pictures add file upload and placement to that same editing path. A saved document contains picture references and the geometry of their canvas items<sup> G3</sup>.

```mermaid
flowchart TD
  A["A non-Blank template sets the starting layout and page type"] --> D["Editor transaction updates the document and its attributes"]
  B["Page setup edits width, colors, headings and header fields"] --> D
  C["Picture controls place images or fill their spots"] --> D
  D --> E["Workspace store saves the document, expected revision and any changed page type"]
  E --> F["Page row holds type and draft row holds document and revision"]
  F -->|"Reopen and restore"| D
```

> *The editor keeps type with the live document for undo. Storage keeps the page type<sup> G7</sup> on the page row and the editable contents on the draft<sup>G4</sup> row.*

## 4. A page's type is stored on its row and follows its draft edits

Following the type from storage to the editor explains how a saved page can keep its type even when an older tab edits it.

### 4.1 Existing pages default to Dashboard and new-editor pages default to Blank

The page type<sup> G7</sup> follows the stored format in the product specification [1]. The five stored values are `blank`, `dashboard`, `article`, `wrapup` and `donor_report`. The column default gives existing rows and legacy inserts the Dashboard type. `rpc_data_pages__create` creates both the new-editor page and its first draft<sup>G4</sup>, at revision<sup>G9</sup> 1. That function supplies Blank when its caller omits the type. `rpc_data_pages__create_copy` supports the editor's conflict-copy flow and uses the source page's type when the caller omits an override. Selecting a non-Blank starting layout sets the type without restricting later edits. An Article can still hold charts, maps and other blocks.

The `DataPageDocument` remains version 1. On reopen, the workspace store reads the draft<sup>G4</sup> and its page row's type through `DataPageDraftClient`. If the paired browser query misses the offline cache, the editor can open from an older cached draft projection and separately cached page metadata. That fallback leaves the type at the loaded revision<sup>G9</sup> unconfirmed for save recovery. `useDataPageEditor` then places that type in the ProseMirror document's root attributes. As the author edits, `useDataPageSaving` sends the type and serialized document back to the workspace store. `DataPageDraftClient` uses the web RPC to write an explicitly changed type in the browser and a local transaction on desktop.

### 4.2 A stale revision cannot change the type

The workspace store sends an expected revision<sup>G9</sup> with the editable document. The web RPC checks access and the grant to edit the draft<sup>G4</sup> before locking the page row. It locks that row before writing the draft and can change the page type<sup> G7</sup> only after the draft insert or update returns a revision.

**File: `supabase/schemas/50.rpc_data_pages__save_draft.sql`**

```sql {10-12,15-18}
create or replace function public.rpc_data_pages__save_draft (
  p_data_page_id uuid,
  p_expected_revision bigint,
  p_document jsonb,
  p_page_type public.data_page_type default null
) returns bigint language plpgsql security invoker
  ...
begin
  ...
  if v_revision is null then
    raise exception 'This page was changed by someone else'
      using errcode = 'check_violation', hint = 'stale_draft';
  end if;
  ...
  if v_type_change_required then
    update public.data_pages p
    set page_type = p_page_type
    where p.id = p_data_page_id;
    ...
  end if;
  ...
end;
```

An omitted type leaves the stored value alone. A required web type update that loses access raises the same edit refusal, rolling the draft<sup>G4</sup> write back. Both the web RPC and the desktop save transaction change the type only when `snapshot_transition_kind` is null. During a snapshot transition<sup> G10</sup> (`publish`, `abort_publish`, `unpublish` or `delete`), the draft can still advance if the save passes the access and revision<sup>G9</sup> checks. The client tracks the editor's selection separately from the type it can confirm was stored at a given revision.

### 4.3 After a save response is lost, the store checks the revision, author, document and type before confirming it

A lost save response leaves the editor unable to tell whether the server applied its write. The store keeps the expected type alongside the document it tried to save, so a later draft<sup>G4</sup> with matching content cannot by itself confirm that the type edit landed.

```mermaid
%%{init: {'themeVariables': {'fontSize': '20px'}}}%%
stateDiagram-v2
  state "Unsaved editor changes" as Dirty
  state "Draft write with expected revision" as Writing
  state "Save confirmed" as Saved
  state "Write failed or response lost" as Waiting
  state "Read current draft after a stale retry" as Checking
  state "Report conflicting draft" as Conflict
  Dirty --> Writing
  Writing --> Saved: Reply confirms the draft revision
  Writing --> Waiting: No confirming reply
  Waiting --> Writing: Retry
  Writing --> Checking: Server reports stale revision
  Checking --> Saved: Stored attempt matches latest edit
  Checking --> Writing: Earlier edit matches or closing reply confirms the stored draft
  Checking --> Waiting: Read cannot confirm the draft
  Checking --> Conflict: Revision advanced too far, author differs, or candidate cannot be matched uniquely
```

> *Matching the saved draft<sup>G4</sup> can confirm an earlier attempt, after which a newer local edit can retry from the recovered revision<sup>G9</sup>.*

#### Step 1. `_writePendingDraft`

The store decides whether to send a type by comparing the editor's choice with the last selection established by a load, an acknowledged write, or a recovered write. A failed response alone leaves that comparison value unchanged. For an omitted type, the store can use the paired type at the expected revision<sup>G9</sup> as evidence for a later retry. Consider revision 7 of a Blank page. Picking Donor report sends the new document, expected revision 7, and `donor_report`. If the response is lost, `recordUnconfirmedSave` keeps the document hash, selected type and expected stored type. A write with an omitted type and no known base type supplies no such candidate.

#### Step 2. `_reconcileDraftSave`

If retrying revision<sup>G9</sup> 7 receives a stale result, the store requests the document and its row type in one read. The recovery path needs revision 8 and the same author for an unanswered write against revision 7. An old cached revision leaves the write failed. A newer revision beyond 8 or a different author is a conflict. When the browser tab is closing, the editor can hand off a pending save. The store records the closing acknowledgment only when the response reports the expected next revision and the attempt still names the original revision. If that reply confirms the stored revision and document during reconciliation, the store retries to consume the acknowledgment directly.

#### Step 3. `_matchRecoveredSave`

The store compares the draft<sup>G4</sup> read from storage against its recorded candidates.

| Previously sent write | Draft read from storage |
| --- | --- |
| Hash of the Donor report document and expected stored type `donor_report` | Revision<sup>G9</sup> 8, same account, same document hash and type `donor_report` |

The matching candidate identifies the equivalent local edit, including the type selected for it. Two tabs signed in to the same account can produce identical content and type, which the store treats as the same result.

When one candidate matches the document and type sent by the retry, the store reports saved at 8. If the retry carries a newer edit, the store updates the expected revision<sup>G9</sup> to 8 and retries that edit. A missing stored type leaves a candidate with matching content unconfirmed. A missing document candidate or a nonmatching or ambiguous type becomes a conflict.

#### Reading the draft and page type together lets the store check the saved edit

A revision<sup>G9</sup> increment can establish that a draft<sup>G4</sup> advanced. The document hash establishes what was written, and the type obtained with that draft establishes the stored type for recovery. The store retains the account check around that read, so a change of account does not turn an earlier account's write into a success in the new session.

## 5. Each template starts as an ordinary editable page

The template<sup>G11</sup> chooser calls the same editor path that later serializes the page, so template structure automatically participates in normal editing and saving.

![A typed page title, an empty writing line and five named template previews](2027-01-01_m13-page-setup-templates-assets/template-chooser.png)

> *Below the typed title, “Write, or press / to add something” marks the empty page body. The five template<sup>G11</sup> previews underneath remain available until the author adds body content.*

### 5.1 A blank body controls when choices appear

`isBlankPage` looks for exactly one empty paragraph without a prompt. The chooser renders when the body is blank and the session is in edit mode. Activating a choice rechecks that the live editor still accepts edits and that the body is still blank. An author can title a page before choosing a template<sup>G11</sup>. Typing a letter in the body makes the choices disappear, and a first prompted paragraph already counts as a page in progress. Blank leaves the document and type as they are and tries to focus the title. Another choice tries to focus the title when it is empty and moves focus to the body when the title is already filled. If the title is hidden, focus goes to the body.

| Choice | Starting width | What the author gets |
| --- | --- | --- |
| Blank | Standard | One empty writing line |
| Dashboard | Full window | Four number slots, a chart and map, then two charts |
| Article or blog post | Narrow | Cover, subtitle and byline<sup>G1</sup>, with narrative prompts and a wider chart |
| Year-end wrap-up | Standard | Cover, subtitle, four number slots, a chart for the year month by month and three picture highlights |
| Donor report | Standard | Logo, subtitle and byline<sup>G1</sup>, with impact, expenses and follow-up sections |

`DataPageTemplates` creates the document the editor will use, including localized headings and prompts and ordinary gadget<sup>G6</sup> defaults. `makeTemplateDrawingFromDataPageDocument` draws a preview from the document's cover and logo settings, page width and block geometry. It includes row proportions and wider pictures and gadgets on Narrow pages. The preview is decorative, and each choice has a readable label and description.

### 5.2 One history step replaces the body, width and type

Choosing a non-Blank template<sup>G11</sup> builds its starting document, then carries already-entered information across before `replaceDataPage` sends the edit. The two history boundaries keep the template choice separate from earlier title typing and subsequent edits.

**File: `src/views/DataPageView/editor/replaceDataPage/replaceDataPage.ts`**

```typescript {7-12,14-15}
export function replaceDataPage(
  editor: Editor,
  document: DataPageDocument.T,
  options: Readonly<{ pageType?: DataPageType }> = {},
): void {
  ...
  const page = schema.nodeFromJSON(DataPageEditorAdapter.toEditor(document));
  tr.replaceWith(0, doc.content.size, page.content);
  const pageType = options.pageType ?? getDataPageAttribute(state, "pageType");
  Object.entries({ ...page.attrs, pageType }).forEach(([name, value]) => {
    tr.setDocAttribute(name, value);
  });
  tr.setSelection(Selection.atStart(tr.doc));
  view.dispatch(closeHistory(tr));
  view.dispatch(closeHistory(view.state.tr));
}
```

For example, an author types “A gift report”, enters “Sam” as the author, leaves the date empty, and picks Donor report. `applyTemplate` gives the page the report's body and Standard width, while retaining the title and both byline<sup>G1</sup> fields, including the empty date. It also retains the page's colors and heading style, filters and field links<sup> G5</sup>. The template<sup>G11</sup> also retains a cover or logo containing a picture, a description, or an upload still in progress. Undo restores the previous body, header, width and type as a single edit. Redo reapplies the same report.

```mermaid
%%{init: {'themeVariables': {'fontSize': '20px'}}}%%
stateDiagram-v2
  state "Blank body, template choices shown" as Offered
  state "Body text entered, choices hidden" as Writing
  state "Template layout and type applied, choices hidden" as Applied
  Offered --> Writing: Type in the page body
  Offered --> Applied: Choose a layout or redo its application
  Applied --> Offered: Undo the template choice
```

> *Typing a title leaves the template<sup>G11</sup> choices available. Applying a layout changes the page contents and type in one history step.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **Blank body** | The body contains one empty, unprompted paragraph. The title may already be filled. |
> | **Choose a layout** | Pick one of the four choices that insert content. Choosing Blank leaves the body and type as they are. |
> | **Undo and redo** | Undo restores the previous body, header, width and type together. Redo reapplies the template<sup>G11</sup>. |

## 6. Page setup changes appearance and header fields as the author works

The template<sup>G11</sup> chooses a starting width. **Page setup** applies future changes to the current page independently of the template and type.

![Page setup popup showing width choices, header switches, and appearance settings](2027-01-01_m13-page-setup-templates-assets/page-setup.png)

> *The panel stays open while width, fields and appearance update on the page beneath it.*

### 6.1 Page setup turns header parts on and off and remembers their values during the editor session

`usePageSetupEdits` checks that the editor is still editable before writing each change. The portal also follows the editor's navigation lock, so an open popover cannot keep changing a page that is waiting to leave.

An absent header key disables the part. An empty string or empty picture spot<sup> G8</sup> means the part is on and ready to fill. **Author and date** is one switch for two fields. Turning off a part clears its saved fields and remembers the prior values in the current editor session for a later toggle on. The title has a separate flag, and setup offers the **Title** switch when the title is hidden. The byline<sup>G1</sup> suggestions put the profile name or today's localized date into the corresponding editable field.

![Article header with an empty cover, subtitle, editable author and date, then the first text prompt and the start of the wider chart](2027-01-01_m13-page-setup-templates-assets/article-header.png)

> *The cover and chart can use Standard width on a Narrow page. The subtitle, author and date are editable above the body.*

### 6.2 Narrow pages can widen the supported blocks while keeping text readable

`DataPageFrame` starts with a 680-pixel Narrow or 880-pixel Standard column when space allows. Full window uses the available page width within its margins. On a Narrow page, a supported block with `wide: true` is a wide block<sup> G12</sup> and can use up to 880 pixels. Paragraphs, quotes, headings and the page title have 38em line limits, so a wider block or page can leave surrounding text readable. The block action covers supported top-level picture, row, canvas<sup>G2</sup>, chart and map blocks. A table uses the chart drawing. Nested blocks and number gadgets<sup>G6</sup> cannot use the action.

A fresh capture of the conditional Title switch and the block menu is unavailable because the app was not started and the saved captures do not show those states.

```text
Page setup (on a page with a hidden title)
  Above the text
    Title                    [off: turn it on to show the title]
    Cover picture            [off]
    Logo                     [off]
    Subtitle                 [off]
    Author and date          [off]

Block options (supported block directly on a Narrow page)
  ...
  Wider than the text        [ ]  Use the Standard column for this block
```

## 7. Pictures can fill header spots or take their own space on canvas

Header and canvas<sup>G2</sup> picture gestures share the file upload path. Each chooses where to put the picture before uploading it.

### 7.1 Dropping or pasting a picture fills the chosen cover or logo spot

When the picture work joined the canvas<sup>G2</sup> work, the editor kept the image and canvas conversions between saved documents and editor nodes. It registered native picture file handling alongside canvas clipboard handling and kept the specialized picture and canvas displays. Unsupported blocks continued to use a non-editable fallback. The merge also kept both chart and picture insertion tests and passed the picture's item size into layout hit-testing.

An empty cover or logo routes a dropped file to that header slot. A paste reaches the slot when **Choose a picture** has focus, including browser events dispatched at the document, its body or the enclosing main region. A clipboard image can also carry a plain-text flavor. When the clipboard's HTML contains text, the picture handler leaves the paste event alone. A slot first checks that the current page can accept uploads. `PictureUploads` keeps the preview while it sends the file and lets the author retry a failure. Once the file is stored, the editor records its picture reference. Turning that part off discards the active upload for the slot, so a late result cannot fill a newly enabled spot. A template<sup>G11</sup> can retain the spot while its upload finishes.

![Empty logo spot in the Donor report template](2027-01-01_m13-page-setup-templates-assets/logo-spot.png)

> *A new Donor report provides this logo spot. Drop and focused paste use the same picture slot as the file chooser after the page is saved in a workspace.*

```mermaid
%%{init: {'themeVariables': {'fontSize': '20px'}}}%%
stateDiagram-v2
  state "Cover or logo off" as Off
  state "Empty cover or logo spot" as Empty
  state "Picture upload in progress" as Uploading
  state "Picture upload failed" as Failed
  state "Stored picture in cover or logo" as Filled
  Off --> Empty: Turn on with no remembered picture
  Empty --> Uploading: Supply a file to the spot
  Uploading --> Filled: Upload succeeds and editor records the picture
  Uploading --> Failed: Upload fails
  Failed --> Uploading: Retry the upload
  Uploading --> Off: Turn off and discard the upload
  Filled --> Off: Turn off and remember the picture
  Off --> Filled: Turn on with a remembered picture
```

> *Turning the cover or logo off discards its pending upload. A late result cannot fill a newly enabled spot.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **Supply a file** | On a saved page that can accept uploads, choose a file, drop it onto the empty spot or paste it while the spot's chooser has focus. |
> | **Remembered picture** | Page setup can restore the last picture when the part is turned back on in the same editor session. |

### 7.2 An open canvas places each picture in a separate box

An empty picture spot<sup> G8</sup> takes priority in `PictureFileDrop` when it has no upload in progress. Otherwise, a drop within an unstacked canvas<sup>G2</sup> selects the area, including when the pointer is over an existing item. `PictureFileInsertion` calls `CanvasItems.add` once per accepted file while building one editor transaction. Each call sees the pictures inserted earlier in that transaction and looks for room for a box that is 480 of the area's 1,200 width units wide and 320 pixels high. For a drop outside an eligible spot on a stacked canvas, the layout search tries an insertion line above or below the area.

```mermaid
flowchart TD
  A["Picture file dropped on the editor"] --> B{"Empty picture spot ready for a file under the pointer?"}
  B -->|Yes| C["Place the first file in the existing spot"]
  B -->|No| D{"Drop selects an unstacked canvas?"}
  D -->|No| E["Use the page-layout drop target if available"]
  D -->|Yes| F["Find a full-size free box for the picture"]
  F -->|"Full-size box found"| G["Insert picture in its own canvas item"]
  F -->|"No full-size box"| H["Extend the canvas and place the picture below existing items"]
```

> *On an unstacked canvas<sup>G2</sup>, the pointer selects the area and the picture gets its own item.*

`CanvasItems` tries the regular grid first, then candidates at the area and item edges. A picture that would overlap another item or need a smaller box gets a full-size box below the lowest existing item. For example, a canvas<sup>G2</sup> 380 pixels high with an item covering the full width down to y = 360 has no free 480-by-320 box. The new picture starts at x = 24, y = 384. Its lower edge is 704, and the canvas extends to 728 with bottom space. The image stays contained within its item's display area, leaving room for the caption or description.

![Canvas area with two pictures in separate boxes and one empty picture spot](2027-01-01_m13-page-setup-templates-assets/canvas-pictures-desktop.png)

> *The tall picture leaves space for its caption and the short picture for its description. The lower placeholder can take a third picture once the page is saved in a workspace.*

![The same canvas with the pictures and empty spot stacked vertically](2027-01-01_m13-page-setup-templates-assets/canvas-pictures-stacked.png)

> *At 390 pixels, the canvas items<sup> G3</sup> stack in reading order without shrinking the whole canvas<sup>G2</sup> into the window.*

A fresh capture of the canvas<sup>G2</sup> insertion controls and active drop highlight is unavailable because the app was not started and the saved captures do not show those states.

```text
Canvas area
  Add to this area  →  Picture  →  empty picture spot
  Empty spot under pointer      →  fills that spot
  Unstacked area              →  one free box per file
  Stacked area outside a spot  →  insertion line above or below the area
```

## 8. Interface changes

The figures follow the author from the five starting choices (§5.1) through the setup popover and editable article header (§6) to empty picture spots<sup> G8</sup> and wide and stacked canvas<sup>G2</sup> layouts (§7). The page type<sup> G7</sup> follows the page in storage. The product's page-list controls for copying a page and changing its type belong to a later release.

## 9. Decisions

- **Keep the page type<sup> G7</sup> on the page row and give it the same editor history as the body.** Storing it only inside the document would make page-list classification depend on opening the draft<sup>G4</sup>. The stored format explicitly keeps type on the page row and in the editor's undo history [1]. Revisit this if the product drops row-level classification.
- **Draw chooser previews from the template<sup>G11</sup> documents.** Separate preview layouts could drift from the inserted rows and widths, which the interaction design requires the previews to show [2]. Revisit this if the product chooses illustrations that intentionally abstract from layout.
- **Grow the canvas<sup>G2</sup> for a picture that cannot fit at its normal size.** Cascading a new picture onto an existing item or shrinking its box could obscure the picture and its fields. Revisit this if a fixed-height canvas has a defined way to keep those controls usable.

## 10. Scope and before-merge checks

The pull request targets the canvas<sup>G2</sup> branch. It also shows the upstream pictures files until their pull request merges. The enable-data-pages flag stays off in production. Apply the picture bucket migrations on staging first and check uploads, reopening and access through real storage. A page cannot be created under an ID that still has pictures. This rule ships in the same release as the picture bucket.

Just before merge, give the `data_page_type` migration a later timestamp if needed so it sorts last, then run `pnpm db:validate-migrations`. Expect one finding on the earlier rename migration. Page conversion and page setup share translation files. Whichever merges second runs `pnpm i18n:extract` and `pnpm i18n:compile` again.

Page conversion and page filters ship separately. Later work covers the reader and phone layout, copying and changing a page type<sup> G7</sup> in the page list, the publish screen, PDF export and integrations. Authors choose from the five built-in templates<sup>G11</sup> in this release.

## 11. Open questions

There are no open questions for the reviewer.

## 12. Sources

[1] *Pages: product spec*, §§6, 7 and M13, [repository specification](https://github.com/AvandarLabs/avandar/blob/ebcca47b285caa56b30fd4af572759750f366546/docs/specs/2026-12-25-data-pages-design.md).

[2] *Pages: interaction design*, §7, [repository specification](https://github.com/AvandarLabs/avandar/blob/ebcca47b285caa56b30fd4af572759750f366546/docs/specs/2026-12-25-data-pages-interaction-design.md).

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. Open a staging build with the branch migrations applied, or prepare an isolated local build using the development prerequisites in `README.md`. For a local build, run the status check before resetting the database. Its first line must name this branch's own switched local Supabase project.

   ```sh
   ava supabase status
   ```

   If the first line identifies the shared `develop` project, switch and run the status check again.

   ```sh
   ava supabase switch
   ava supabase status
   ```

   Stop before resetting if the first line fails to confirm this branch's own switched project. Once it confirms that project, reset the local database. The standard seed is enough.

   ```sh
   pnpm db:reset
   ```

   Make `enable-data-pages` available in `VITE_FEATURE_FLAGS`. For a local build, start the app and open the printed URL.

   ```sh
   pnpm dev
   ```

   For the local seed workspace, use the test account in `seed/SeedData.ts`. Open **Dashboards** in the seeded `avandar-labs` workspace, then choose **Create a dashboard** for each fresh page in the steps below.
2. In **Page title**, type the following text, then choose **Donor report** below the empty writing line.

   > A gift report

   Confirm the title stays, **Page content** receives focus, and the first prompt starts with **Thank them**. Wait for **Saved**, then use **Undo** to restore the empty body and the five choices. Wait for **Saved** again before using **Redo** to restore the report. Wait for **Saved** and reload. The title and **What your gift did** should still be present.
   - **Before this change:** the blank page offered buttons to insert individual blocks.
   - **Now:** the title survives choosing a layout, and undo and redo restore the layout and its stored type together.
3. Use a fresh page for each remaining option. **Blank** should focus the title. **Dashboard** should show a full-width layout with four number slots and chart and map blocks. **Article or blog post** should be narrow with a cover, byline<sup>G1</sup> and wider chart. **Year-end wrap-up** should have a cover and three highlights. On another new page, press Enter from **Page title** and type a letter in **Page content**. Confirm the five choices disappear.
4. Open **Page setup** and choose **Narrow**, **Ocean** and **Serif**. Enable **Subtitle** and **Author and date**, then press Escape to close the panel. Fill **Subtitle**. Click the button labeled **Use "…"** with your profile name beside **Author**, then click **Use today**. Turn **Author and date** off and back on in the same editor session and confirm both values return. Wait for **Saved** and reload to check that the style, subtitle and byline<sup>G1</sup> persist.
5. Switch to a 1440-pixel-wide window and collapse any sidebar that reduces the page's space. Insert a **Chart** from **Page content** using the slash menu. Focus the chart's first button, press Escape, then press Shift+F10 to open **Block options**. Check **Wider than the text**. On **Narrow**, confirm the block grows from 680 to 880 pixels while staying centered. Close the menu and add a paragraph to **Page content** with this text.

   > Our community team organized visits across the county and shared what they learned with the people who helped plan the clinics. The team will use that feedback to decide where to hold its next round of visits and which hours will make it easier for families to attend.

   Switch the page to **Standard** and **Full window** and confirm the paragraph remains capped at 38em.
6. In **Page setup**, enable **Cover picture** and **Logo** on a fresh saved page. Drag `public/logo.png` onto the empty cover. Open `public/logoWhite.png` in an image viewer and copy the image, Tab to the empty logo's **Choose a picture** button, and paste. Wait until both uploads finish and the editor shows **Saved**, then reload. Confirm each image is in its chosen header field and the body has no duplicate.
7. On a fresh page, open the slash menu in **Page content**, choose **Canvas<sup>G2</sup> area**, and drag `public/logo.png` and `public/logoWhite.png` into the area together. Confirm each appears in a separate item with room for its controls. Use **Add to this area**, then **Picture**, to create an empty spot and drop a file on it. Confirm the existing spot fills. At a 390-pixel-wide viewport, confirm the objects stack within the page and a drop outside a spot goes above or below the canvas.
8. Open a fresh page and keep it open. In another tab, open `/avandar-labs/settings/language` and select **Arabic**. Return to the page and choose **تقرير المانحين**. Verify that Arabic headings and prompts appear and the first row starts from the right. Repeat with a fresh page in **Portuguese** at a 1024-pixel-wide viewport with the chat sidebar collapsed. Choose **Relatório para doadores** and check that the donor story quote has room to wrap before the following prompt. Restore your starting language when finished.
9. Use these focused checks in the configured test environment. Run each browser spec by itself. The template<sup>G11</sup> spec checks the type through undo and redo, old calls, saving and reopening, localization, and the rendered layout. The picture spec checks uploads and positioning. The native drop spec checks that picture drops go to the editor without taking file imports from the rest of the app.

   ```sh
   pnpm test:e2e data-page-templates.spec.ts
   ```

   ```sh
   pnpm test:e2e data-page-pictures.spec.ts
   ```

   ```sh
   pnpm test:e2e data-page-native-picture-drop.spec.ts
   ```

10. Run the focused template<sup>G11</sup> definition, editor history and save recovery tests. Every test should pass, including preservation of the byline<sup>G1</sup> pair and a retry when the draft<sup>G4</sup> was saved but the reply was lost.

   ```sh
   pnpm test:frontend src/views/DataPageView/templates/DataPageTemplates/DataPageTemplates.test.ts src/views/DataPageView/page/BlankPageChoices/applyTemplate/applyTemplate.test.tsx src/views/DataPageView/storage/createWorkspaceDataPageStore/__tests__/createWorkspaceDataPageStore.recovery.test.ts
   ```

11. Check **Page setup** with an already hidden title and verify that canvas<sup>G2</sup> picture insertion expands a full area. The setup test starts from a document with its title hidden and checks that the **Title** switch disappears after the title is restored. The picture test checks that a full-size box is added and undo brings the area back to its earlier height.

   ```sh
   pnpm test:frontend src/views/DataPageView/page/PageSetup/PageSetupButton.test.tsx src/views/DataPageView/pictures/PictureFilesExtension/__tests__/PictureFilesExtension.canvasDrop.test.ts
   ```

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Byline | The author and date fields shown beneath a page's title or subtitle. |
| **G2** Canvas (canvas area, canvas areas) | A page area where authors position and resize items freely. On a narrow screen its items can stack in reading order. |
| **G3** Canvas item | A positioned and sized box inside a canvas<sup>G2</sup> area that holds a page block, such as a picture. |
| **G4** Draft | The editable saved version of a page, stored separately from its page row and identified by a revision<sup>G9</sup>. |
| **G5** Field links | Saved links between fields on a page that allow related fields to be treated as corresponding. |
| **G6** Gadget | A page block that displays workspace data, such as a chart, map, or headline number. |
| **G7** Page type | A saved classification such as Blank or Donor report, stored on the page row. It starts as a default or comes from a selected template<sup>G11</sup>, and the page can hold any supported block. |
| **G8** Picture spot | An empty place on a page or in its header where an author can choose, paste, or drop a picture. |
| **G9** Revision | A number identifying a saved draft<sup>G4</sup> version. A save names the version it started from to detect another edit. |
| **G10** Snapshot transition | A page operation in progress that publishes the page, cancels a publish, unpublishes the page, or deletes it. An otherwise eligible draft<sup>G4</sup> save can advance the revision<sup>G9</sup> during the operation while the stored page type<sup> G7</sup> stays the same. |
| **G11** Template | One of five starting page layouts, with its own page type<sup> G7</sup>, width, header parts, and editable contents. |
| **G12** Wide block | A supported block that can use the Standard column width when the page is Narrow. |

</small>
