import { promiseMap } from "@utils/promises/promiseMap/promiseMap.ts";
import { describe, expect, it } from "vitest";

describe("promiseMap", () => {
  it("maps every item through an async callback", async () => {
    const result = await promiseMap([1, 2, 3], async (num) => {
      return num * 2;
    });
    expect(result).toEqual([2, 4, 6]);
  });

  it("accepts sync callbacks", async () => {
    const result = await promiseMap([1, 2, 3], (num) => {
      return num + 1;
    });
    expect(result).toEqual([2, 3, 4]);
  });

  it("preserves input order in the result array", async () => {
    const result = await promiseMap([1, 2, 3], async (num) => {
      await new Promise((resolve) => {
        setTimeout(resolve, num === 1 ? 20 : 0);
      });
      return num;
    });
    expect(result).toEqual([1, 2, 3]);
  });

  it("returns an empty array for an empty input", async () => {
    expect(
      await promiseMap([], async (num) => {
        return num;
      }),
    ).toEqual([]);
  });
});
