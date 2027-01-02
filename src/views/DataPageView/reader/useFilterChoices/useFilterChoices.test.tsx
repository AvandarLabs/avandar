/**
 * Reader choices start with the saved page and live in the reader's session.
 */

import { expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { act, renderHook } from "@/test-utils";
import { useFilterChoices } from "./useFilterChoices";

it("restores page and nested block defaults without changing the document", () => {
  const county = {
    id: "county",
    label: "County",
    mode: "contains",
    targets: [],
    default: "Kern",
  } satisfies DataPageDocument.Filter;
  const document: DataPageDocument.T = {
    ...DataPageDocument.makeEmpty(),
    filters: [county],
    blocks: [
      {
        id: "box",
        type: "container",
        surface: "none",
        blocks: [
          {
            id: "number",
            type: "gadget",
            kind: "number",
            settings: { query: { sql: "SELECT 1" } },
            ownFilters: [{ ...county, id: "own-county", default: "Alpine" }],
          },
        ],
      },
    ],
  };
  const { result } = renderHook(() => {
    return useFilterChoices(document);
  });

  expect(result.current.choices).toEqual({
    county: { contains: "Kern" },
    "own-county": { contains: "Alpine" },
  });
  act(() => {
    result.current.setChoices({ county: { contains: "Orange" } });
  });
  expect(result.current.choices).toEqual({ county: { contains: "Orange" } });
  act(() => {
    result.current.reset();
  });
  expect(result.current.choices).toEqual({
    county: { contains: "Kern" },
    "own-county": { contains: "Alpine" },
  });
  expect(document.filters).toEqual([county]);
});
