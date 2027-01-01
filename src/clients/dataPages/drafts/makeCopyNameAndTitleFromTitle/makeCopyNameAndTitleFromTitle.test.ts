/** Copy names keep a translated suffix without inventing a page title. */
import { describe, expect, it } from "vitest";
import { i18n } from "@/i18n/i18n";
import { makeCopyNameAndTitleFromTitle } from "./makeCopyNameAndTitleFromTitle";

describe("makeCopyNameAndTitleFromTitle", () => {
  it.each([
    ["Meals", "Meals (copy)", "Meals (copy)"],
    ["", "Untitled page (copy)", "Untitled page (copy)"],
    ["   ", "Untitled page (copy)", "Untitled page (copy)"],
    ["Meals (copy)", "Meals (copy) (copy)", "Meals (copy) (copy)"],
  ])("gives %j its own copy name and title", (title, name, copyTitle) => {
    expect(
      makeCopyNameAndTitleFromTitle({
        title,
        translate: (message) => {
          return i18n._(message);
        },
      }),
    ).toEqual({ name, title: copyTitle });
  });

  it("keeps the copy suffix after a long title", () => {
    expect(
      makeCopyNameAndTitleFromTitle({
        title: "M".repeat(200),
        translate: (message) => {
          return i18n._(message);
        },
      }),
    ).toEqual({
      name: `${"M".repeat(200)} (copy)`,
      title: `${"M".repeat(200)} (copy)`,
    });
  });
});
