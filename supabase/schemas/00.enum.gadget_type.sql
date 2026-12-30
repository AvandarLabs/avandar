/**
 * Kinds of gadget a comment can reference. A gadget is any platform object
 * a comment can link or embed. See docs/measles-demo/gadgets.md.
 *
 * Enum values:
 *
 * `data_page` - A row in `data_pages`.
 * `data_page_tile` - A DataViz block inside a data page's `config`. The
 *   reference's id is the data page's and its sub id is the block's.
 * `dataset` - A row in `datasets`.
 * `map` - A row in `maps`.
 * `concept` - A case type, a row in `concepts`.
 * `individual` - A case, a row in `individuals`.
 */
create type public.gadget_type as enum(
  'data_page',
  'data_page_tile',
  'dataset',
  'map',
  'concept',
  'individual'
);
