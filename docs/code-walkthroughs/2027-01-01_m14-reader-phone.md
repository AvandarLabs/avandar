# Reading a data page

## From a saved document to a page

[makeReaderDocument](../../shared/models/DataPage/reader/makeReaderDocument/makeReaderDocument.ts)
projects the page's stored blocks into reading order. A spot that still shows
its starter hint has no place in the article. A paragraph that an author
filled and then cleared retains its blank line. A heading appears when its
section has content, and a peer heading still ends the preceding section
when that peer's section is empty. The projection leaves the saved document
intact, so these rules apply consistently every time a page opens.

[DataPageReader](../../src/views/DataPageView/reader/DataPageReader/DataPageReader.tsx)
renders that projection as an article with a heading, filters and blocks.
Its block renderer uses the same typography, picture and box styles as the
editor. The subtle box uses the lighter surface and the neutral box carries
the darker fill. The reader's import test follows the runtime graph to keep
Tiptap, Puck and the editor session outside this entry point.

## Layout at narrow widths

[DataPageReader.module.css](../../src/views/DataPageView/reader/DataPageReader/DataPageReader.module.css)
uses the width of the page frame to stack columns below 600 CSS pixels. A
page can reach that width through its own size setting, the Phone frame,
a narrower browser window or zoom. The canvas projection reads items from
the top down and then from the start edge. Each item gets its own framed
block in a narrow layout. Chart and map tiles keep their configured heights.

A row made entirely of numbers has its own layout. At narrow widths, the
numbers form pairs and an odd last number spans both tracks. The editor uses
the same rule so an author can see the result on a narrow canvas. Both
layouts use logical edges, so the first number in a pair sits on the right
in Arabic. Empty list columns do not interrupt a pair, including when their
nested lists are empty. A divider remains visible.

## Edit, Reader and Phone

[PageViewArea](../../src/views/DataPageView/page/PageView/PageViewArea.tsx)
switches between Edit and the two previews. Reader uses the current page
width. Phone makes the frame narrow on a desktop and uses the available
width on a small screen. Both previews use the current in-memory document
so they can show an edit while it is being saved. The editor stays mounted
behind these desktop previews. Returning restores the editing position and
keeps the editor's chart instances.

[MeasuredPlotRoot](../../src/lib/ui/viz/MeasuredPlotRoot.tsx) gives Recharts
a positive size and holds the last one while the editor is hidden. Fluid
charts measure the tile. Pie, donut, funnel and radar measure their own
chart roots, so their labels, fixed dimensions and theme scale still fit
the plot.

## Opening the draft at its view address

The [authenticated preview route](../../src/routes/_auth/$workspaceSlug/dashboards/preview/$dataPageId.tsx)
opens a saved draft for a signed-in user who can edit the page. The draft
read is tied to the opening account and checks access before showing stored
content. Viewers without draft access see the appropriate existing page
or unpublished state. The draft notice explains who can see the page. A
touch phone at the edit address renders the loaded draft in the same reader
and prompts the author to edit on a computer. It opens no editor or saving
session.

The reader uses live gadget data for charts, numbers and maps. A reader's
map is drawn only after every dataset in it has been checked.

## Filters, chart links and reloads

[ReaderFilterBar](../../src/views/DataPageView/reader/ReaderFilterBar.tsx)
starts from the saved filter choices. The reader's changes live in that
view and Reset restores the original choices. On a narrow frame the bar
uses up to two lines and puts the remaining choices under More filters.
An outside press or keyboard focus leaving the bar and its lists folds it
again, with chosen filters first. On a narrow page the list fits within the
page margins and the visible Phone frame. It returns focus to its trigger
when dismissed from the keyboard. The clear control has a 40-pixel touch
height.

A view address can name one chart through the `tile` search parameter.
[useHighlightTile](../../src/views/DataPageView/reader/useHighlightTile/useHighlightTile.ts)
waits for the target and the laid-out filter bar, brings the chart below
the sticky filter bar with a 16-pixel gap where space permits, and focuses
it with a visible outline. The [reload notice](../../src/views/DataPageView/notices/ReloadNotice/ReloadNotice.tsx)
uses a light surface across the draft and existing page views so the
message is readable against different shells.
