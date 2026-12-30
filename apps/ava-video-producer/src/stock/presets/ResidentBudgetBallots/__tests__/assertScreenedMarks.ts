import assert from "node:assert/strict";
import { getSharedBox, type PaintedShape } from "./ballotPaint";

/** The shapes under one marker that leave any ink on the canvas. */
export function getInkedShapes({
  shapes,
  marker,
}: Readonly<{
  shapes: readonly PaintedShape[];
  marker: string;
}>): PaintedShape[] {
  return shapes.filter(({ markers, ink }) => {
    return marker in markers && ink !== undefined;
  });
}

/** Asserts that every mark in sight lies wholly behind its own screen. */
export function assertScreenedMarks({
  shapes,
  label,
}: Readonly<{ shapes: readonly PaintedShape[]; label: string }>): void {
  const screens = getInkedShapes({ shapes, marker: "data-privacy-screen" });
  getInkedShapes({ shapes, marker: "data-ballot-mark" }).forEach((mark) => {
    const screen = screens.find(({ markers }) => {
      return (
        markers["data-privacy-screen"] === mark.markers["data-ballot-mark"]
      );
    });
    assert.ok(screen, `${label}: a mark without a screen`);
    assert.ok(screen.order > mark.order, `${label}: a mark on top`);
    assert.ok(mark.ink);
    assert.deepEqual(
      getSharedBox(mark.ink, screen.shape),
      mark.ink,
      `${label}: a mark beside its screen`,
    );
  });
}
