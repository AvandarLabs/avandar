# Pages: interaction design

Part of the [product spec](2026-12-25-data-pages-design.md). It says how pages behave under someone's hands. The approved prototype shows the look. [DESIGN.md](../../DESIGN.md) and [PRODUCT.md](../../PRODUCT.md) stay the authority on style. Each milestone marked **Design** details its own part with the `impeccable` skill before its plan is final.

## 1. Who it is for

| Who | Situation |
| --- | --- |
| **Author:** public health, humanitarian or nonprofit staff. Knows the subject, is comfortable in documents and slides, not in BI tools | Writes a recurring update under time pressure, often on a modest laptop |
| **Reader:** a colleague, a funder or a member of the public with a link and no account | Has one question ("what about my county?"), often on a phone |

The author thinks of a document. The reader thinks of a web page. Neither thinks of a "dashboard builder".

## 2. Three behaviors

1. **Write.** Click and type. `/` adds anything. Settings sit on the block.
2. **Arrange.** Drag beside, between, or into a free area. Drag edges for width, height and space.
3. **Ask.** Click a bar, point, slice, row or place. The rest of the page answers for it. Click again to go back.

**Never:** a permanent side panel, a whiteboard look, a second accent color, motion that explains nothing, or a word the author would have to look up ("cross-filter", "join", "SQL" outside "Advanced").

## 3. Writing (M05)

- A new page opens with the cursor in the title. Enter moves into the page.
- `/` or the add button opens one list: text blocks, gadgets, row templates, canvas area, picture. Typing narrows it. Entries that are not built yet are not shown.
- Selecting text shows a small toolbar: bold, italic, underline, link, heading, list.
- A gadget is selected by its grip or border. Typing never replaces a selected gadget. Backspace deletes it only when the whole block is selected, and undo brings it back with its state.
- Pasted text keeps headings, lists, links and emphasis. Everything else becomes plain text.

## 4. Arranging (M06, M09)

| To | Do this | Without dragging |
| --- | --- | --- |
| Put two things side by side | Drag one to the other's edge. A blue line shows where it lands | Block menu: "Put beside" |
| Stack things beside a tall one | Drop above or below, inside the column | Block menu: "Move up", "Move down" |
| Change widths | Drag the gap. It stops at quarters and thirds | Block menu: width, or arrow keys on the focused gap |
| Line up with other rows | Automatic near an edge in the rows above and below. Alt turns it off | The same stops with arrow keys |
| Change height | Drag the bottom edge | Block menu: height |
| Add breathing room | Drag the handle above a row | Block menu: space above |
| Place freely or overlap | Add a canvas area and drag inside it | Arrow keys nudge, Shift for larger steps, "Bring forward", "Send back" |

- Handles show near the pointer or on the selected block, not everywhere at once.
- The block toolbar sits on the block's own title line when there is room, so that it never covers the sentence above.
- One drop is one undo.
- In Arabic everything mirrors, including which edge a drag starts from.

## 5. Setting up a gadget (M07)

- Settings open on the block. The first choice is the dataset, then what to show, in plain words: "Cases, by county, largest first".
- Data already used on the page is offered first.
- A question typed in natural language is another way to the same result. SQL is under "Advanced".
- "Show title" can be turned off when a heading above already says it.
- Bars show the top rows that fit and say so.

## 6. Filters and clicks

### Page filters (M10)

- "Add page filter" asks for a field. The values come from the data.
- **One field, one chip.** If the page has a County filter, a click shows inside that chip. If not, a chip appears. There is never a control that says "All counties" while the page shows Los Angeles.
- The filter menu says that a filter set while editing is what readers start with.
- **No block stays silent.** One that cannot follow says "Not filtered by County" and why. The author gets the fix as a button in the same line. The reader gets the fact without the fix.
- At rest, a block shows only its period. It names the choice, or what could not follow, only when that is true.

### Clicks (M20, M24)

- **A click is a question, not an edit.** It is not saved, not undone with undo, and not what readers start with.
- **The clicked block explains itself.** It keeps all its data, lights up what was chosen, fades the rest, and says "Page shows Los Angeles".
- **While editing, a click selects the block and a second click picks a mark,** as in slide software. While reading, one click is enough.
- **"When clicked" has three answers:** filter this page (the default), open another page (from M27), or do nothing.
- Clicking a point in time chooses its whole period, such as that month.
- Choices on different fields add up. A new choice on the same field replaces the old one. Shift-click adds to it.
- **Keyboard:** Tab to a chart, map or table. Arrows move between marks, Enter chooses, Escape clears. Each change is announced, with how many blocks could not follow.

### Linking data (M24)

One plain question, asked once per page: **"Same thing, different name?"** Each row pairs two field names and shows evidence: "56 of 58 match, like Los Angeles and Los Angeles County". Suggestions wait for a click. The author can look at the values that did not match before deciding.

### Going to another page (M21, M27)

Clicking Fresno opens "County detail" with its chip reading Fresno. A strip above the page always offers "Back to California COVID update" and returns to the same place, scroll and choices. The browser's Back button does the same.

## 7. Page setup and templates (M13)

### Width

| Choice | Width | For | Text |
| --- | --- | --- | --- |
| Narrow | 680 px | Reading | 18 px, title 32 px |
| Standard | 880 px | Words and data together | 16 px, title 32 px |
| Full | The window | Many charts at once | 16 px, title 26 px |

- There is no pixel field and no fourth choice. On phones all three are the same.
- A line of text is never longer than 38 times the text size, also on a full page.
- **"Wider than the text"** is a switch on a chart, map, table, picture, row or canvas area on a narrow page. It gives the Standard width. The cover uses the same width.

### Header

The title, then what the author turns on in Page setup: cover, logo, subtitle, author, date. An empty one is a spot while editing, and is not shown to readers.

### The five templates

| Template | Width | Header | Blocks |
| --- | --- | --- | --- |
| Blank | Standard | Title | One empty line |
| Dashboard | Full | Title | Four numbers. A chart and a map. Two charts |
| Article or blog post | Narrow | Cover, title, subtitle, author, date | An opening, one wider chart, the story, a picture, an ending |
| Year-end wrap-up | Standard | Cover, title, subtitle | An opening, four numbers, the year by month, three moments with pictures, thanks |
| Donor report | Standard | Logo, title, subtitle, author, date | Thanks, three numbers, a chart and a map, one story, how the money was spent (a list), what comes next |

1. **Blank is the page you are already on.** The five templates sit under the cursor, with Blank chosen. Adding anything to the page makes them go away. There is no dialog.
2. **Templates are offered only while the page is empty.** One is never merged into a page with content.
3. Each template is drawn from its own blocks and width, so the picture cannot promise something else.
4. Picking one keeps a title that is already there. The cursor goes to the title, or to the first spot when there is one.
5. **Spots, not sample text.** A spot says what belongs there: "Say what the chart shows, in words." Sample sentences get published by accident.
6. One undo takes the whole template away, and the type goes back to Blank.
7. **Nothing is locked to a type.** Any page can hold anything. The type is a label for lists and filtering, and can be changed later.
8. Row templates live in the `/` list, not under the page templates.

## 8. Pictures (M11)

- Add by button, drop or paste. Each picture asks for a description, and says that readers who cannot see it will hear it.
- PNG, JPEG and WebP. Anything else gets "Use a PNG, JPEG or WebP picture".
- The page keeps the picture's shape while it loads, so nothing jumps.
- Covers are cut to fit from the middle.

## 9. Reading, phones and PDF (M14, M17)

- Readers never see an empty spot, a hint, or a heading with nothing under it.
- On a phone: one column, numbers two by two, filter chips always in reach, nothing scrolls sideways.
- A PDF breaks between blocks and never through a chart. A heading stays with what follows it. Filters are written as words. Full pages print sideways.
- "Save as PDF" sits beside "Publish" and on the published page. It prints what is on screen. A draft says "Draft" and the date it was saved.

## 10. The list of pages (M15)

Not designed yet. The milestone starts with a design that covers: the type on each page, filtering by type, changing a type, "Make a copy", and what a list with only one type looks like (most workspaces on the day of the switch).

## 11. Publishing

### From M16

- One screen, not a small dialog. **Left:** who can open the page and at which address, as today. **Right:** "What visitors can see", column by column with an example value, so that "County" is recognized by "Los Angeles". Columns that stay private are listed once.
- **Cases (M25)** are listed apart: each field with an example value, off until the publisher turns it on, and one line that says "212 cases become public with these 4 fields."
- Holding a column back names the blocks it affects, before publishing.
- It says how many spots are left empty and goes to the first.
- It says that visitors can download the rows behind the charts, and suggests a PDF when the rows are about people.
- **Publishing again** says that it replaces what is behind the same link, and offers "Make a copy" for the next report.
- The button says what it will do: "Publish" or "Update public page".
- The published page ends with "Published December 25, 2026. The numbers stay as they were that day." With "Full data" (M32) it says when they were last refreshed.

### From M30: how the page answers

The screen asks one question, "When visitors filter this page", and shows the consequence beside the answer as soon as it changes.

| Answer | What visitors get | When the data changes | If our servers are down |
| --- | --- | --- | --- |
| Data on this page | The page and its data. Anyone can download it | Publish again | Keeps working |
| Approved data, on our servers | Results from approved columns and rows, never the file | Publish again | Filters pause |
| Full data, on our servers | Results from all current rows, never the file | Refreshed every hour. The screen suggests another answer for a report | Filters pause |

- Both server answers carry a "Paid plans" tag. On a paid plan, "Approved data" is chosen at first for a new page. Pages published before keep "Data on this page" until the author changes it. On the free plan both are visible and turned off, with one line saying why. The same holds for a page that shows single records.
- The screen says "You are never billed extra", how much of the monthly allowance is left, and what happens when it runs out.
- One answer covers the whole page. A linked page has its own.
- **Paused:** the page shows its published results and says "Filters are paused". "Try again" appears when the servers are down, not when the allowance is used up. What the visitor had chosen comes back with the servers.
- **Waiting for a result:** the old numbers stay, faded, under their old description until the new ones arrive.

### Small groups (M30)

| Choice | Consequence shown, from the page's own data |
| --- | --- |
| Hide small groups, smallest group shown: 5 (2 to 99, with "Back to 5") | "When a visitor picks one place and one month, 27 of 912 results are hidden, such as Sierra in May." |
| Show every group | "Visitors can see that Sierra had 1 case in May. In a small place, people may know who that is." |

- **A hidden group reads** "Fewer than 5" for counts and "Hidden" for averages and shares. Never "Under 5", which means an age group to health staff. Charts and maps use one small gray square, with a line above: "6 counties are hidden. Each has fewer than 5 cases."
- **Nothing leaks by looks.** Hidden groups come last in name order. A line breaks and does not dip. Tooltips and arrow keys say the same words. Zero also reads "Fewer than 5".
- **What counts as the size.** Rows, when each row is one person. A column that counts people, when each row is already a total. The publisher sees which one is used and can change it.
- Authors always see every number while editing. Only the published page hides them.

## 12. States to check where they apply

- **Page:** blank, template just added, half filled, filled, arrived from another page, published, published and then changed, opened by someone who can only view, from a newer version.
- **Block:** not set up, loading, at rest, chosen from, following, cannot follow, no rows for the choice, some groups hidden, all groups hidden, deleted, no access, failed.
- **Data:** 1 to about 60 categories, long names, 8 to 245 points in time.
- **Languages:** English, Arabic, and one long one (German or French).
