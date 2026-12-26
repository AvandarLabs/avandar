# Page format

`DataPageDocument` defines the stored page and its reader independently of the editor and runtime. A block with an unknown type, unsupported fields, or an invalid shape is kept as `unknown` with its raw value, so saving a page does not discard content this version cannot understand. Page-level problems such as duplicate IDs still make the page invalid; a newer version is available for reading only.

The reader selects a schema by block type and place. Rows and canvases fit at page level, but not inside a cell. Containers have separate page and cell forms, so their children follow the rules for where they appear. A block that does not fit becomes `unknown` without hiding its valid surroundings.

## Technical choices

| Choice | Rationale |
| --- | --- |
| Separate `ContainerBlock` and `CellContainerBlock` types | TypeScript rejects the self-referential generic alias; the two types express the same placement rules. |
| Require a block in pages, columns, canvas items, and containers | A blank paragraph represents an empty page, giving it one stable stored form. |
| Omit empty marks and lists, but retain empty strings | A canonical form supports exact round trips; an empty string can represent a field enabled but not yet filled. |
| Allow each formatting kind once per text run | An editor cannot preserve duplicate instances of the same formatting. |
| Use whole numbers and keep canvas items within 1200 units | Integer geometry avoids fractional drift during resizing. |
| Provide storage checks, ID collection, mapping, and filtering alongside the walkers | Saving, publishing, and templates can use shared traversal instead of walking the tree independently. |

## Runtime checks

Each runtime stored and read 3,000 random pages:

| Runtime | Output |
| --- | --- |
| Deno | `0 of 3000 pages changed` |
| Chromium | `chromium: 0 of 3000 pages changed` |
| Firefox | `firefox: 0 of 3000 pages changed` |
| WebKit | `webkit: 0 of 3000 pages changed` |

An edge function importing the format must add `"uuid": "npm:uuid@11"` to its own `deno.json`, because the format's UUID helper imports that dependency.
