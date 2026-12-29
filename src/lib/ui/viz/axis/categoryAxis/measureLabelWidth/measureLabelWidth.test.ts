import { describe, expect, it } from "vitest";
import {
  AXIS_TICK_CHAR_WIDTH_RATIO,
  AXIS_TICK_FONT_SIZE,
} from "@/lib/ui/viz/ChartConstants";
import { measureLabelWidth } from "@/lib/ui/viz/axis/categoryAxis/measureLabelWidth/measureLabelWidth";

describe("measureLabelWidth", () => {
  it("estimates a positive finite width from text length when document is unavailable", () => {
    const width = measureLabelWidth({
      text: "hello",
      font: "12px sans-serif",
    });

    expect(Number.isFinite(width)).toBe(true);
    expect(width).toBeGreaterThan(0);
    expect(width).toBe(5 * AXIS_TICK_FONT_SIZE * AXIS_TICK_CHAR_WIDTH_RATIO);
  });
});
