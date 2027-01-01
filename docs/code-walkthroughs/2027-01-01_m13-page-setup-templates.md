# Data page setup and templates

A new data page opens with an editable title and a blank line. The chooser
underneath gives authors five ways to begin. Page setup stays in the toolbar so
authors can change the page's appearance and header as they write.

## Starting from a template

[DataPageTemplates](../../src/views/DataPageView/templates/DataPageTemplates.ts)
builds ordinary page documents for Blank, Dashboard, Article or blog post,
Year-end wrap-up, and Donor report. Each template specifies a page width, any
header fields to reveal, and the blocks to fill. Text spots start with localized
hints that reserve space when they wrap. Chart, map, and number blocks use the
same default setting values as individually inserted gadgets. Templates can set
their own display heights, and authors can connect their data after choosing a
template. The Dashboard ends with two charts, with space for the author to keep
writing below them.

[The chooser](../../src/views/DataPageView/page/BlankPageChoices/BlankPageChoices.tsx)
appears in an editable page whose body has only a single empty, unprompted
paragraph. Choosing Blank focuses the title. Choosing another template focuses
the title if it is empty or puts the cursor in the page if the title is filled.
The chooser disappears as soon as the body gains content. Each preview is drawn
from the same blocks that the editor inserts, including each row's column
widths and the wider cover and chart on the narrow Article template. The
previews are decorative for assistive technology. Each button has a
label and short description, and the editor announces when it inserts a template.

[Applying a template](../../src/views/DataPageView/page/BlankPageChoices/applyTemplate.ts)
keeps the title and other filled header fields, including a picture description
or a cover or logo whose upload is pending or can be retried. It keeps the theme,
heading font, filters, and field links while adopting the template's width.
[The editor replacement](../../src/views/DataPageView/editor/replaceDataPage/replaceDataPage.ts)
puts the blocks, header, page width, and page type in one history step. Undo
brings back the previous page and page type together.

## Setting up the page

[Page setup](../../src/views/DataPageView/page/PageSetup/PageSetupButton.tsx)
applies changes live and creates an undo step for each edit. It offers three
widths, six themes, and three heading styles, alongside switches for the cover,
logo, subtitle, and byline. A page with a hidden title also has a switch to show
it. The popover stays open while the page changes, and Escape closes it and
returns focus to the toolbar button. Both the chooser and setup check that the
draft is still editable before changing it.

[The page frame](../../src/views/DataPageView/page/DataPageFrame/DataPageFrame.module.css)
provides the shared width, color, and typography variables.
[Text block styles](../../src/views/DataPageView/blocks/TextBlocks.module.css)
cap text lines at 38em. The frame lets eligible top-level blocks grow to the
standard width on a narrow page, and the cover uses the same wider column.
Narrow windows limit the available width for every block.

Turning off a header part clears it from the page. Turning it back on in the
same session restores its previous content. Empty covers and logos accept a
dropped image or a paste while the spot is focused. Switching off a picture
part discards its in-flight upload so a late result cannot fill a different spot.
The byline offers shortcuts for the current profile name and today's localized
date. Either shortcut fills its field and moves focus forward. Readers see only
the filled header fields.

Dropping pictures on open canvas space gives each file its own item in free
space and keeps existing items clear. Dropping on an empty picture spot fills
that spot. When canvas items stack on a narrow screen, a drop outside a spot
goes above or below the area. [Canvas picture browser coverage](../../tests/e2e/data-page-pictures.spec.ts)
checks that pictures fit within items at desktop and phone widths and that a
keyboard user can add a picture to a canvas.

The chooser uses the Avandar neutral palette for the preview shapes and small
descriptions. This keeps the shapes distinct from the white preview surface
and puts description text above 4.5:1 contrast on all six page themes. Page setup
notes also use quiet neutral shades with sufficient contrast on the popover.
The byline shortcuts use the neutral subtle-button treatment. Checked header
switches keep their visible thumb and focus ring with a neutral track.

## Saving the page type

[The page-type migration](../../supabase/migrations/20270101044009_data_page_type.sql)
gives existing rows the Dashboard type and creates new drafts as Blank unless
the creation call specifies another type. The browser and desktop writers save
the type with the draft revision. Older save calls that omit the type preserve
the stored value. Copies keep the source type unless they explicitly supply one,
and the copy and save operations retain their permission checks. The saver keeps
the type paired with the document it acknowledged, so an interrupted save can
recover the correct draft revision and type.

## Regression coverage

[Template and setup browser coverage](../../tests/e2e/data-page-templates.spec.ts)
exercises choosing templates, keyboard setup, wide blocks, localized text, and
older draft callers. Focused tests also cover undo and redo, the editable-draft
guards, pending and failed header uploads, and the neutral treatment of the
byline shortcuts and checked switches.

Rendered QA covers all five templates at 1440, 1024, and 768 pixels in English,
Arabic, and Portuguese, alongside a design check that flagged five prescribed
font sizes, two inherited corner radii, and two prescribed heading preview fonts.
