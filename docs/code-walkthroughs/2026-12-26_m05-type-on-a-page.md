# Typing on a page

The development-only page editor opens a browser-stored `DataPageDocument` in Tiptap and saves edits back to the same format. `DataPageEditorAdapter` converts the header, style, filters and field links to root attributes and delegates blocks to `DataPageBlockAdapters`. It restores shared block attributes and IDs on the way back. Unsupported blocks become locked nodes containing the original block, so opening and saving preserves them. Adjacent equivalent text can be joined and marks normalized. `DataPageUpkeep` maintains IDs during editing, and the saver serializes writes through the storage interface. The browser store serializes the document, checks the stored revision, and writes synchronously, including during page teardown. A stale revision is refused before the write.

## Gadgets and the editor shell

A gadget node view attaches a host from `WidgetHostRegistry`; `WidgetHostLayer` renders the live React widget into that host. The registry owns the element outside the editor's DOM, so replacing or moving a node view does not restart the gadget. It parks up to five detached hosts for undo and restores descendant scroll positions when reattaching them.

Four details preserve expected interaction:

- `focusDataPage` focuses synchronously when Enter leaves the title, so the first typed characters reach the body.
- The gadget node view supplies `selectNode` without making the whole gadget browser-draggable, leaving dragging inside a map available to the map.
- `BlockGuards` protects selected gadgets and locked blocks from destructive text replacement, paste and drop. It briefly disables editing during composition on a selected block, preventing input from writing into adjacent text.
- The gadget node view forwards clipboard events addressed inside a selected gadget to the page when the selection belongs to the page. This handles Safari's event targeting.

Stored center and end text alignment and quote attribution names are preserved and displayed, but this editor offers no controls to set or change them. A new line after aligned text retains its alignment. Select All can select page content, and Mod+K opens the link field for an eligible text selection. Picture and canvas blocks have dedicated locked views; other unsupported blocks use the generic locked view.

The add button opens the slash menu using a temporary line or an existing blank line. Opening, filtering and canceling an untouched search stay out of undo history, preserving pending redo. Choosing a filtered result removes the temporary query and inserts the block in one undo step; undo restores the exact page and redo restores the block. Closing a nonempty search preserves its text as one undoable edit. A reused blank line recovers its hint when restored, and saving excludes active temporary search content.

## Extension points

Add supported block conversions to `DataPageBlockAdapters` and editor nodes to `createDataPageNodes`; locked blocks preserve types that lack an adapter. `InsertItems` supplies the add and slash menus, and `GadgetViews` registers gadget renderers. The shell has separate handles, menu, overlays, cover, logo, byline and blank-page components for future interactions and presentation. `DataPageStore` allows storage beyond the current browser store; the save status and gadget frame also have dedicated components for extension.

## Verification and limits

In earlier verification, headless writing tests passed in Chromium, Firefox and WebKit, five per browser. The focused sanitizer and adapter suites passed 44 tests. Earlier Firefox and WebKit gadget runs each passed one test and skipped the Chromium-only simulated input-method case; the Firefox keyboard suite passed three. The keyboard walkthrough covered writing, slash insertion, formatting and linking, gadget navigation, deletion and undo. A headless Chromium test simulates input-method slash composition and selects a filtered Quote. A native input method was not verified.

Microsoft Word copied a synthetic document to the native clipboard. Its captured HTML was replayed through Chromium's clipboard with a trusted keyboard paste: the heading, two list levels and tab-separated table row survived, while the footnote was omitted. A direct headless system-paste probe supplied no clipboard data. Google Docs required sign-in, so a live Docs paste was not checked.

WebKit's accessibility tree exposed the title and content fields, heading level, slash choices and selection, named formatting toolbar, pressed Bold state and saved status. The local accessibility harness supplied an empty response for an unrelated dataset lookup. Spoken VoiceOver announcements were not checked because the headless browser had no foreground window.

Visual checks covered three page widths at 1440, 1024 and 400 pixels, focus, reduced motion, Arabic direction, toolbar placement, text reflow and 200% browser zoom. Undo equality was checked for typing and gadget deletion, not every command; color and type-size checks were spot checks, not exhaustive audits. The browser shell logged a local authentication error unrelated to the editor. Format, type checking and lint remain for the phase-end checks.
