import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import type { Json } from "$/types/database.types.ts";

type GadgetContent = Pick<DataPageDocument.GadgetBlock, "kind" | "settings">;

const SAMPLE_GADGET: GadgetContent = {
  kind: "sample",
  settings: { label: "Sample" },
};

const COUNTY: DataPageDocument.FieldTarget = {
  datasetId: "00000000-0000-4000-8000-00000000d001",
  columnName: "Admin2",
};

const HEADER: DataPageDocument.Header = {
  title: "California COVID update",
  hideTitle: true,
  subtitle: "What changed in May",
  author: "Dana Reyes",
  date: "2026-12-26",
  cover: { picture: { fileId: "cover-file" }, alt: "A clinic at dawn" },
  logo: { picture: null, alt: "" },
};

const FILTERS: DataPageDocument.Filter[] = [
  {
    id: "filter-county",
    label: "County",
    targets: [COUNTY],
    mode: "select_multi",
    options: [],
    defaults: ["Kern"],
  },
  {
    id: "filter-status",
    label: "Status",
    targets: [{ caseTypeId: "case-type-1", fieldId: "status" }],
    mode: "select_single",
    options: ["Open", "Closed"],
    defaults: [],
    keepOutOfLinks: true,
  },
  {
    id: "filter-place",
    label: "Place contains",
    targets: [COUNTY],
    mode: "contains",
    default: "",
  },
  {
    id: "filter-date",
    label: "Date",
    targets: [{ ...COUNTY, columnName: "date" }],
    mode: "date_range",
    start: "2020-12-01",
    end: "2020-12-31",
  },
];

const FIELD_LINKS: DataPageDocument.FieldLink[] = [
  {
    id: "link-county",
    fields: [
      COUNTY,
      {
        datasetId: "00000000-0000-4000-8000-00000000d002",
        columnName: "county_name",
        ignoreEnding: " County",
      },
    ],
  },
];

/** Every kind of formatting, alone and together. */
const FORMATTED_TEXT: DataPageDocument.Inline[] = [
  { type: "text", text: "Cases fell " },
  { type: "text", text: "by half", marks: [{ type: "bold" }] },
  { type: "text", text: " in " },
  {
    type: "text",
    text: "May",
    marks: [{ type: "bold" }, { type: "italic" }, { type: "code" }],
  },
  { type: "hardBreak" },
  { type: "text", text: "Read ", marks: [{ type: "underline" }] },
  { type: "text", text: "the old report", marks: [{ type: "strike" }] },
  {
    type: "text",
    text: "the data",
    marks: [{ type: "link", attrs: { href: "https://example.org/data" } }],
  },
];

const TEXT_BLOCKS: DataPageDocument.TextBlock[] = [
  { type: "heading", id: "heading-1", level: 1, content: _text("Summary") },
  { type: "paragraph", id: "paragraph-1", content: FORMATTED_TEXT },
  {
    type: "heading",
    id: "heading-2",
    level: 2,
    align: "center",
    content: _text("Where"),
  },
  {
    type: "paragraph",
    id: "paragraph-empty",
    spaceAbove: 24,
    content: [],
    hint: "Say what the chart shows, in words",
  },
  { type: "heading", id: "heading-3", level: 3, content: _text("Who") },
  { type: "heading", id: "heading-4", level: 4, content: [], hint: "Heading" },
  {
    type: "quote",
    id: "quote-1",
    align: "end",
    content: _text("We ran out of beds twice."),
    cite: "A nurse in Kern",
  },
  {
    type: "quote",
    id: "quote-empty",
    content: [],
    hint: "Quote",
  },
  {
    type: "list",
    id: "list-1",
    list: {
      ordered: true,
      start: 3,
      items: [
        {
          content: _text("Hospitals"),
          lists: [
            { ordered: false, items: [{ content: [], hint: "Which one" }] },
          ],
        },
        { content: _text("Clinics") },
      ],
    },
  },
  { type: "code", id: "code-1", code: "select 1;\n", language: "sql" },
  { type: "divider", id: "divider-1" },
];

const PICTURE: DataPageDocument.ImageBlock = {
  type: "image",
  id: "image-1",
  picture: { fileId: "picture-file" },
  alt: "People waiting outside a clinic",
  caption: "Photo: Dana Reyes",
  width: 1600,
  height: 900,
  wide: true,
};

/** A block from a version of the app that does not exist yet. */
const TIMELINE = {
  type: "timeline",
  id: "timeline-1",
  Steps: [{ at: "2020-03-19", snake_case: null }],
} satisfies Json;

function _text(text: string): DataPageDocument.Inline[] {
  return [{ type: "text", text }];
}

type GadgetFields = Partial<DataPageDocument.GadgetBlock> &
  Pick<DataPageDocument.GadgetBlock, "id"> & { gadget: GadgetContent };

function _makeGadget(options: GadgetFields): DataPageDocument.GadgetBlock {
  const { gadget, ...fields } = options;
  const settings =
    fields.settings !== undefined ? fields.settings : gadget.settings;
  return {
    type: "gadget",
    ...gadget,
    ...fields,
    settings: structuredClone(settings),
  };
}

/** A tall gadget beside two stacked ones, and a row of four. */
function _makeRows(gadget: GadgetContent): DataPageDocument.RowBlock[] {
  return [
    {
      type: "row",
      id: "row-tall",
      columns: [
        {
          id: "column-1",
          width: 800,
          blocks: [_makeGadget({ gadget, id: "gadget-tall", height: 640 })],
        },
        {
          id: "column-2",
          width: 400,
          blocks: [
            _makeGadget({ gadget, id: "gadget-top", name: "By month" }),
            _makeGadget({ gadget, id: "gadget-bottom", hideName: true }),
            {
              type: "unknown",
              raw: { ...structuredClone(TIMELINE), id: "timeline-2" },
            },
          ],
        },
      ],
    },
    {
      type: "row",
      id: "row-four",
      spaceAbove: 40,
      wide: true,
      columns: [1, 2, 3, 4].map((place) => {
        return {
          id: `column-four-${place}`,
          width: 300,
          blocks: [_makeGadget({ gadget, id: `gadget-four-${place}` })],
        };
      }),
    },
  ];
}

/** A canvas area with one item over another. */
function _makeCanvas(gadget: GadgetContent): DataPageDocument.CanvasBlock {
  return {
    type: "canvas",
    id: "canvas-1",
    height: 420,
    wide: true,
    items: [
      {
        id: "canvas-item-1",
        x: 0,
        y: 0,
        width: 1200,
        height: 420,
        blocks: [_makeGadget({ gadget, id: "gadget-canvas-map" })],
      },
      {
        id: "canvas-item-2",
        x: 780,
        y: 24,
        width: 360,
        height: 120,
        blocks: [
          { type: "paragraph", id: "canvas-text", content: _text("Kern") },
        ],
      },
    ],
  };
}

/** A container in a column, which may hold no rows. */
const CALLOUT: DataPageDocument.CellContainerBlock = {
  type: "container",
  id: "container-callout",
  surface: "warning",
  blocks: [
    {
      type: "paragraph",
      id: "callout-text",
      content: _text("Numbers for May are not final."),
    },
  ],
};

/** A section holding a row, which holds a callout and a gadget. */
function _makeContainers(
  gadget: GadgetContent,
): DataPageDocument.ContainerBlock[] {
  return [
    {
      type: "container",
      id: "container-section",
      surface: "subtle",
      title: "By place",
      maxWidth: "wide",
      blocks: [
        {
          type: "row",
          id: "row-in-container",
          columns: [
            {
              id: "column-in-container-1",
              width: 500,
              blocks: [structuredClone(CALLOUT)],
            },
            {
              id: "column-in-container-2",
              width: 700,
              blocks: [
                _makeGadget({
                  gadget,
                  id: "gadget-in-container",
                  pageFilters: { except: ["filter-status"] },
                  ownFilters: [
                    { ...structuredClone(FILTERS[0]!), id: "own-filter" },
                  ],
                  onSelect: { action: "openDataPage", targetId: "page-2" },
                }),
              ],
            },
          ],
        },
      ],
    },
  ];
}

/**
 * One large page with every block, field, and filter the format has, and
 * the same ids every time. Tests of the editor, the reader, publishing, and
 * search use it to show that nothing on a page is forgotten. Pass `gadget`
 * to fill its gadget blocks with something the test can draw.
 */
export function makeFullDataPage(
  options: Readonly<{ gadget?: GadgetContent }> = {},
): DataPageDocument.T {
  const { gadget = SAMPLE_GADGET } = options;
  return {
    version: DataPageDocument.VERSION,
    header: structuredClone(HEADER),
    style: { width: "narrow", theme: "ocean", typography: "serif" },
    filters: FILTERS.map((filter) => {
      return structuredClone(filter);
    }),
    fieldLinks: FIELD_LINKS.map((link) => {
      return structuredClone(link);
    }),
    blocks: [
      ...TEXT_BLOCKS.map((block) => {
        return structuredClone(block);
      }),
      structuredClone(PICTURE),
      {
        type: "image",
        id: "image-url",
        picture: { url: "https://example.org/image.png" },
        alt: "",
      },
      { type: "image", id: "image-empty", picture: null, alt: "" },
      _makeGadget({ gadget, id: "gadget-wide", wide: true, height: 320 }),
      _makeGadget({ gadget, id: "gadget-alone", pageFilters: "none" }),
      ..._makeRows(gadget),
      _makeCanvas(gadget),
      ..._makeContainers(gadget),
      { type: "unknown", raw: structuredClone(TIMELINE) },
    ],
  };
}
