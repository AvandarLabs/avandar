import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices.ts";

const BASE = { id: "f", label: "County", targets: [] };

function multi(
  options: Readonly<{ id?: string; defaults: string[] }>,
): DataPageDocument.Filter {
  return { ...BASE, mode: "select_multi", options: [], ...options };
}

function text(
  options: Readonly<{ id?: string; default: string }>,
): DataPageDocument.Filter {
  return { ...BASE, mode: "contains", ...options };
}

function dates(
  options: Readonly<{ id?: string; start?: string; end?: string }>,
): DataPageDocument.Filter {
  return { ...BASE, mode: "date_range", ...options };
}

describe("FilterChoices", () => {
  it("leaves out filters that keep every row", () => {
    expect(
      FilterChoices.fromDefaults([
        multi({ id: "a", defaults: [] }),
        multi({ id: "b", defaults: ["Kern"] }),
        text({ id: "c", default: "  " }),
        dates({ id: "d", start: "2020-05-01" }),
      ]),
    ).toEqual({ b: { in: ["Kern"] }, d: { from: "2020-05-01" } });
  });

  it("leaves out a stored date bound that is not a real date", () => {
    expect(
      FilterChoices.fromDefaults([
        dates({ id: "a", start: "2020-02-30", end: "2020-12-31" }),
        dates({ id: "b", start: "2020-05-01", end: "soon" }),
        dates({ id: "c", start: "2020-13-01", end: "2021-02-29" }),
      ]),
    ).toEqual({ a: { to: "2020-12-31" }, b: { from: "2020-05-01" } });
    expect(
      FilterChoices.getDefault(dates({ start: "soon" })),
    ).toBeUndefined();
  });

  it("ignores spaces around a stored text and leaves out blank values", () => {
    expect(
      FilterChoices.fromDefaults([
        multi({ id: "a", defaults: [" Kern ", " ", ""] }),
        text({ id: "b", default: " fever " }),
      ]),
    ).toEqual({ a: { in: ["Kern"] }, b: { contains: "fever" } });
  });

  it("starts with the choices of page filters and of blocks' own filters", () => {
    const document: DataPageDocument.T = {
      ...DataPageDocument.makeEmpty(),
      filters: [multi({ id: "page", defaults: ["Kern"] })],
      blocks: [
        {
          type: "gadget",
          id: "block",
          kind: "chart",
          settings: {},
          ownFilters: [text({ id: "own", default: "fever" })],
        },
      ],
    };

    expect(FilterChoices.fromDocument(document)).toEqual({
      page: { in: ["Kern"] },
      own: { contains: "fever" },
    });
  });

  it.each([
    {
      filter: multi({ defaults: ["Kern"] }),
      test: { in: ["Alpine"] },
      expected: multi({ defaults: ["Alpine"] }),
    },
    {
      filter: text({ default: "fever" }),
      test: { contains: "cough" },
      expected: text({ default: "cough" }),
    },
    {
      filter: dates({ start: "2020-05-01" }),
      test: { to: "2020-12-31" },
      expected: dates({ end: "2020-12-31" }),
    },
  ])(
    "replaces the start with a new choice ($filter.mode)",
    ({ filter, test, expected }) => {
      expect(FilterChoices.toDefaults(filter, test)).toStrictEqual(expected);
    },
  );

  it.each([
    {
      filter: multi({ defaults: ["Kern"] }),
      test: { contains: "Alpine" },
      expected: multi({ defaults: [] }),
    },
    {
      filter: text({ default: "fever" }),
      test: { in: ["cough"] },
      expected: text({ default: "" }),
    },
    {
      filter: dates({ start: "2020-05-01", end: "2020-12-31" }),
      test: { in: ["2020-06-01"] },
      expected: dates({}),
    },
  ])(
    "clears the start on a choice of another kind ($filter.mode)",
    ({ filter, test, expected }) => {
      expect(FilterChoices.toDefaults(filter, test)).toStrictEqual(expected);
    },
  );

  it.each([
    multi({ defaults: ["Kern"] }),
    text({ default: "fever" }),
    dates({ end: "2020-12-31" }),
  ])("stores a choice so that it reads back the same ($mode)", (filter) => {
    const test = FilterChoices.getDefault(filter);

    expect(
      FilterChoices.getDefault(FilterChoices.toDefaults(filter, test)),
    ).toEqual(test);
    expect(
      FilterChoices.getDefault(FilterChoices.toDefaults(filter, undefined)),
    ).toBeUndefined();
  });
});
