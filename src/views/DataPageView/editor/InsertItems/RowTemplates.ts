import { msg } from "@lingui/core/macro";
import {
  IconColumns2,
  IconLayoutBoardSplit,
  IconLayoutColumns,
  IconLayoutSidebarRight,
} from "@tabler/icons-react";
import { uuid } from "$/lib/uuid";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { GadgetViews } from "@/views/DataPageView/gadgets/GadgetViews/GadgetViews";
import type { InsertItem } from "@/views/DataPageView/editor/InsertItems/InsertItem.types";

/** A ready-made row. Once added it is an ordinary row of the page. */
type RowTemplate = Omit<InsertItem, "makeBlock"> & {
  makeBlock: () => DataPageDocument.RowBlock;
};

type TemplateColumn = {
  /** Its part of the row's width. */
  share: number;
  blocks: DataPageDocument.CellBlock[];
};

/** Tall enough for an empty number to show what to choose without scrolling. */
const NUMBER_HEIGHT = 196;

/** Two charts and the space between them end level with the map. */
const SIDE_CHART_HEIGHT = 240;
const TALL_MAP_HEIGHT = SIDE_CHART_HEIGHT * 2 + 24;

function _makeRow(
  columns: readonly TemplateColumn[],
): DataPageDocument.RowBlock {
  return {
    type: "row",
    id: uuid(),
    columns: columns.map(({ share, blocks }) => {
      return {
        id: uuid(),
        width: Math.round(DataPageDocument.WIDTH_UNITS * share),
        blocks,
      };
    }),
  };
}

/** A blank line, which its column shows as a spot to fill. */
function _makeOpenSpot(): DataPageDocument.CellBlock {
  return { type: "paragraph", id: uuid(), content: [] };
}

/** A gadget that says what it still needs. */
function _makeGadget(
  options: Pick<DataPageDocument.GadgetBlock, "kind" | "height">,
): DataPageDocument.CellBlock {
  const settings = GadgetViews.get(options.kind)?.defaultSettings ?? {};
  return { type: "gadget", id: uuid(), settings, ...options };
}

/** The rows the add menu offers, in order. */
export const RowTemplates: readonly RowTemplate[] = [
  {
    id: "twoColumns",
    group: "layout",
    label: msg`Two equal columns`,
    icon: IconColumns2,
    keywords: msg`side by side half row layout`,
    makeBlock: () => {
      return _makeRow([
        { share: 1 / 2, blocks: [_makeOpenSpot()] },
        { share: 1 / 2, blocks: [_makeOpenSpot()] },
      ]);
    },
  },
  {
    id: "twoThirds",
    group: "layout",
    label: msg`Two thirds, one third`,
    icon: IconLayoutSidebarRight,
    keywords: msg`side by side wide narrow row layout columns`,
    makeBlock: () => {
      return _makeRow([
        { share: 2 / 3, blocks: [_makeOpenSpot()] },
        { share: 1 / 3, blocks: [_makeOpenSpot()] },
      ]);
    },
  },
  {
    id: "fourNumbers",
    group: "layout",
    label: msg`Four numbers`,
    icon: IconLayoutColumns,
    keywords: msg`figures totals row layout columns`,
    isSuggested: true,
    makeBlock: () => {
      return _makeRow(
        Array.from({ length: 4 }, () => {
          const number = { kind: "number", height: NUMBER_HEIGHT };
          return { share: 1 / 4, blocks: [_makeGadget(number)] };
        }),
      );
    },
  },
  {
    id: "mapAndCharts",
    group: "layout",
    label: msg`Map and two charts`,
    icon: IconLayoutBoardSplit,
    keywords: msg`stacked graphs row layout columns`,
    isSuggested: true,
    makeBlock: () => {
      const map = { kind: "map", height: TALL_MAP_HEIGHT };
      const chart = { kind: "chart", height: SIDE_CHART_HEIGHT };
      return _makeRow([
        { share: 1 / 2, blocks: [_makeGadget(map)] },
        { share: 1 / 2, blocks: [_makeGadget(chart), _makeGadget(chart)] },
      ]);
    },
  },
];
