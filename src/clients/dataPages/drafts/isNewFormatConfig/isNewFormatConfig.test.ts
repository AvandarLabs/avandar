/** Empty objects alone mark a data page as using its draft document. */
import { describe, expect, it } from "vitest";
import { isNewFormatConfig } from "./isNewFormatConfig";

describe("isNewFormatConfig", () => {
  it.each([
    [{}, true],
    ["{}", true],
    ["  { }  ", true],
    [{ content: [] }, false],
    [null, false],
    [undefined, false],
    [[], false],
    ["[]", false],
    ["broken", false],
    ["null", false],
    [1, false],
    ["1", false],
    ['"{}"', false],
  ])("recognizes %j as new format: %s", (config, expected) => {
    expect(isNewFormatConfig(config)).toBe(expected);
  });
});
