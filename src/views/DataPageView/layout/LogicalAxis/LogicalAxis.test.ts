import { describe, expect, it } from "vitest";
import { LogicalAxis } from "@/views/DataPageView/layout/LogicalAxis/LogicalAxis";

const BOX = { left: 100, width: 400 };

describe("LogicalAxis", () => {
  it("measures from the left edge in a left-to-right page", () => {
    const offset = LogicalAxis.getInlineOffset({
      box: BOX,
      clientX: 150,
      direction: "ltr",
    });

    expect(offset).toBe(50);
  });

  it("measures from the right edge in a right-to-left page", () => {
    const offset = LogicalAxis.getInlineOffset({
      box: BOX,
      clientX: 150,
      direction: "rtl",
    });

    expect(offset).toBe(350);
  });

  it("puts an inline offset back at the same screen position", () => {
    const clientX = LogicalAxis.getClientX({
      box: BOX,
      inlineOffset: 350,
      direction: "rtl",
    });

    expect(clientX).toBe(150);
  });
});
