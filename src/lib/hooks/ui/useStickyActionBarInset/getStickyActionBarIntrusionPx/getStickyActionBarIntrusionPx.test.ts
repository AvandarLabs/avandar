import { describe, expect, it } from "vitest";
import { getStickyActionBarIntrusionPx } from "@/lib/hooks/ui/useStickyActionBarInset/getStickyActionBarIntrusionPx/getStickyActionBarIntrusionPx";

describe("getStickyActionBarIntrusionPx", () => {
  it("measures from the viewport's bottom edge to the bar's top", () => {
    expect(
      getStickyActionBarIntrusionPx({
        barRect: { top: 828, bottom: 888, width: 800, height: 60 },
        viewportHeight: 900,
      }),
    ).toBe(72);
  });

  // The gap between the bar's bottom and the viewport's counts: the dock has
  // to clear the bar's top edge wherever the bar's own bottom happens to sit.
  it("includes the slate's padding below the bar", () => {
    expect(
      getStickyActionBarIntrusionPx({
        barRect: { top: 800, bottom: 860, width: 800, height: 60 },
        viewportHeight: 900,
      }),
    ).toBe(100);
  });

  it("is zero for a bar scrolled past the fold", () => {
    expect(
      getStickyActionBarIntrusionPx({
        barRect: { top: 1200, bottom: 1260, width: 800, height: 60 },
        viewportHeight: 900,
      }),
    ).toBe(0);
  });

  // A bar taller than the viewport would otherwise push the dock off the top.
  it("never exceeds the viewport height", () => {
    expect(
      getStickyActionBarIntrusionPx({
        barRect: { top: -300, bottom: 900, width: 800, height: 1200 },
        viewportHeight: 900,
      }),
    ).toBe(900);
  });

  it("is zero for a hidden bar with zero width and height", () => {
    expect(
      getStickyActionBarIntrusionPx({
        barRect: { top: 0, bottom: 0, width: 0, height: 0 },
        viewportHeight: 900,
      }),
    ).toBe(0);
  });

  it("is zero for a collapsed bar with zero height", () => {
    expect(
      getStickyActionBarIntrusionPx({
        barRect: { top: 820, bottom: 820, width: 800, height: 0 },
        viewportHeight: 900,
      }),
    ).toBe(0);
  });

  it("is zero for a bar scrolled completely above the viewport", () => {
    expect(
      getStickyActionBarIntrusionPx({
        barRect: { top: -120, bottom: -60, width: 800, height: 60 },
        viewportHeight: 900,
      }),
    ).toBe(0);
  });

  it("is zero when the bar bottom edge sits at the top of the viewport", () => {
    expect(
      getStickyActionBarIntrusionPx({
        barRect: { top: -60, bottom: 0, width: 800, height: 60 },
        viewportHeight: 900,
      }),
    ).toBe(0);
  });

  it("is zero when the viewport height is zero", () => {
    expect(
      getStickyActionBarIntrusionPx({
        barRect: { top: 0, bottom: 60, width: 800, height: 60 },
        viewportHeight: 0,
      }),
    ).toBe(0);
  });
});
