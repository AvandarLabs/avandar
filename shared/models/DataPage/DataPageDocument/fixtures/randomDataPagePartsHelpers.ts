import { DATA_PAGE_MARK_TYPES } from "$/models/DataPage/DataPageDocument/DataPageDocument.constants.ts";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import type { Chooser } from "$/models/DataPage/DataPageDocument/fixtures/createChooser.ts";
import type { Json } from "$/types/database.types.ts";

const TEXTS = [
  "Cases fell",
  " ",
  "المقاطعة",
  "a\u00a0b",
  "🙂",
  "x < y & z",
  "1. ",
];

/** Sometimes a value, sometimes a field left out altogether. */
export function maybe<TFields extends object>(
  choose: Chooser,
  makeFields: () => TFields,
): Partial<TFields> {
  return choose.chance(0.4) ? makeFields() : {};
}

function _makeInlines(choose: Chooser): DataPageDocument.Inline[] {
  return choose.list({
    min: 0,
    max: 4,
    make: (): DataPageDocument.Inline => {
      if (choose.chance(0.15)) {
        return { type: "hardBreak" };
      }
      const formatting = DATA_PAGE_MARK_TYPES.filter(() => {
        return choose.chance(0.2);
      }).map((type): DataPageDocument.Mark => {
        return { type };
      });
      const marks: DataPageDocument.Mark[] = choose.chance(0.15)
        ? [
            ...formatting,
            { type: "link", attrs: { href: "https://example.org/a?b=1" } },
          ]
        : formatting;
      return {
        type: "text",
        text: choose.oneOf(TEXTS),
        ...(marks.length > 0 ? { marks } : {}),
      };
    },
  });
}

function _makeList(options: {
  choose: Chooser;
  depth: number;
}): DataPageDocument.List {
  const { choose, depth } = options;
  const ordered = choose.chance(0.5);
  return {
    ordered,
    ...(ordered && choose.chance(0.4) ? { start: choose.int(-1, 9) } : {}),
    items: choose.list({
      min: 1,
      max: 3,
      make: () => {
        return {
          content: _makeInlines(choose),
          ...maybe(choose, () => {
            return { hint: "What happened" };
          }),
          ...(depth < 2 && choose.chance(0.3)
            ? { lists: [_makeList({ choose, depth: depth + 1 })] }
            : {}),
        };
      },
    }),
  };
}

/** An id, and sometimes space above. */
export function makeRandomBlockBase(choose: Chooser): {
  id: string;
  spaceAbove?: number;
} {
  return {
    id: choose.id(),
    ...maybe(choose, () => {
      return { spaceAbove: choose.int(0, 200) };
    }),
  };
}

/** A text block of any type, empty or not. */
export function makeRandomTextBlock(
  choose: Chooser,
): DataPageDocument.TextBlock {
  const base = {
    ...makeRandomBlockBase(choose),
    ...maybe(choose, () => {
      return { align: choose.oneOf(["center", "end"] as const) };
    }),
  };
  const content = _makeInlines(choose);
  const hint = maybe(choose, () => {
    return { hint: "Say what the chart shows, in words" };
  });
  return choose.oneOf<() => DataPageDocument.TextBlock>([
    () => {
      return { ...base, type: "paragraph", content, ...hint };
    },
    () => {
      const level = choose.oneOf([1, 2, 3, 4] as const);
      return { ...base, type: "heading", level, content, ...hint };
    },
    () => {
      const cite = maybe(choose, () => {
        return { cite: choose.oneOf(["", "A nurse in Kern"]) };
      });
      return { ...base, type: "quote", content, ...cite, ...hint };
    },
    () => {
      return { ...base, type: "list", list: _makeList({ choose, depth: 0 }) };
    },
    () => {
      const language = maybe(choose, () => {
        return { language: choose.oneOf(["", "sql"]) };
      });
      const code = choose.oneOf(["", "select 1;\n  -- two", "\tx\r\n"]);
      return { ...base, type: "code", code, ...language };
    },
    () => {
      return { ...base, type: "divider" };
    },
  ])();
}

/** A dataset column or a case field. */
export function makeRandomFieldTarget(
  choose: Chooser,
): DataPageDocument.FieldTarget {
  return choose.chance(0.7)
    ? { datasetId: "dataset-1", columnName: choose.oneOf(["Admin2", "Año"]) }
    : { caseTypeId: "type-1", fieldId: "case" };
}

/** A filter of any mode. */
export function makeRandomFilter(choose: Chooser): DataPageDocument.Filter {
  const base = {
    id: choose.id(),
    label: choose.oneOf(["County", ""]),
    targets: choose.list({
      min: 0,
      max: 3,
      make: () => {
        return makeRandomFieldTarget(choose);
      },
    }),
    ...maybe(choose, () => {
      return { keepOutOfLinks: true as const };
    }),
  };
  return choose.oneOf<() => DataPageDocument.Filter>([
    () => {
      return {
        ...base,
        mode: choose.oneOf(["select_single", "select_multi"] as const),
        options: choose.oneOf([[], ["Kern", "Alpine"]]),
        defaults: choose.oneOf([[], ["Kern"]]),
      };
    },
    () => {
      return { ...base, mode: "contains", default: "" };
    },
    () => {
      const start = maybe(choose, () => {
        return { start: "2020-12-01" };
      });
      return { ...base, mode: "date_range", ...start };
    },
  ])();
}

/** Any settings a gadget might store, including the awkward ones. */
function _makeSettings(choose: Chooser): Json {
  return choose.oneOf<Json>([
    null,
    {},
    { sql: "select 1", Snake_Case: null, nested: [{ deep: [1, "2", true] }] },
    ["a", 0.5, -3],
  ]);
}

/** A gadget with any mix of its optional fields. */
export function makeRandomGadgetBlock(
  choose: Chooser,
): DataPageDocument.GadgetBlock {
  return {
    ...makeRandomBlockBase(choose),
    type: "gadget",
    kind: choose.oneOf(["chart", "map", "from_the_future"]),
    settings: _makeSettings(choose),
    ...maybe(choose, () => {
      return { name: choose.oneOf(["", "Cases by month"]) };
    }),
    ...maybe(choose, () => {
      return { hideName: true as const, wide: true as const };
    }),
    ...maybe(choose, () => {
      return { height: choose.int(1, 900) };
    }),
    ...maybe(choose, () => {
      return {
        pageFilters: choose.oneOf(["none" as const, { except: ["f1"] }]),
        ownFilters: choose.list({
          min: 0,
          max: 2,
          make: () => {
            return makeRandomFilter(choose);
          },
        }),
      };
    }),
    ...maybe(choose, () => {
      return {
        onSelect: choose.oneOf([
          { action: "none" as const },
          { action: "openDataPage" as const, targetId: "page-2" },
        ]),
      };
    }),
  };
}

/** A picture, or an empty spot for one. */
export function makeRandomImageBlock(
  choose: Chooser,
): DataPageDocument.ImageBlock {
  return {
    ...makeRandomBlockBase(choose),
    type: "image",
    alt: choose.oneOf(["", "A clinic"]),
    picture: choose.oneOf<DataPageDocument.Picture | null>([
      null,
      { fileId: "file-1" },
      { url: "https://example.org/a.png" },
    ]),
    ...maybe(choose, () => {
      return { width: 1600, height: 900, caption: "" };
    }),
    ...maybe(choose, () => {
      return { wide: true as const };
    }),
  };
}

/** Blocks a newer version might store, or that this one refuses. */
export function makeRandomUnknownBlock(
  choose: Chooser,
): DataPageDocument.UnknownBlock {
  return {
    type: "unknown",
    raw: choose.oneOf<Json>([
      null,
      "text",
      { type: "timeline", id: choose.id(), Steps: [{ at: 1 }] },
      { type: "divider", id: choose.id(), colour: "red" },
      { type: "unknown", raw: { type: "divider" } },
    ]),
  };
}
