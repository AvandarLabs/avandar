/** Invalid address parameters do not prevent the list from opening. */
import { describe, expect, it } from "vitest";
import { DataPageListSearchSchema } from "./DataPageListSearch";

describe("DataPageListSearchSchema", () => {
  it("keeps valid fields and drops invalid fields independently", () => {
    expect(
      DataPageListSearchSchema.parse({
        sort: "bad",
        order: "asc",
        type: "unknown",
      }),
    ).toEqual({ sort: undefined, order: "asc", type: undefined });
    expect(
      DataPageListSearchSchema.parse({
        sort: "edited",
        order: "bad",
        type: "article",
      }),
    ).toEqual({ sort: "edited", order: undefined, type: "article" });
    expect(DataPageListSearchSchema.parse({})).toEqual({});
  });
});
