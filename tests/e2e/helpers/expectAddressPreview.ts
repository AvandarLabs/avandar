import { expect } from "@playwright/test";
import type { Locator } from "@playwright/test";

type PreviewTarget = {
  candidate: { latitude: number; longitude: number };
  ordinal: number;
};

function _isVisiblePreview(
  element: Element,
  { candidate, ordinal }: PreviewTarget,
): boolean {
  const map = window.__avandarE2EMap;
  if (!map || map.isMoving()) {
    return false;
  }
  const pin = Array.from(
    map.getCanvasContainer().querySelectorAll(".maplibregl-marker"),
  ).find((marker) => {
    return marker.textContent === String(ordinal);
  });
  if (!pin) {
    return false;
  }
  const bounds = pin.getBoundingClientRect();
  const canvas = map.getCanvas().getBoundingClientRect();
  const popover = element.getBoundingClientRect();
  const projected = map.project([candidate.longitude, candidate.latitude]);
  const isAtCandidate =
    Math.abs(bounds.left + bounds.width / 2 - canvas.left - projected.x) < 2 &&
    Math.abs(bounds.top + bounds.height / 2 - canvas.top - projected.y) < 2;
  const isInsideCanvas =
    bounds.width > 0 &&
    bounds.height > 0 &&
    bounds.left >= canvas.left &&
    bounds.right <= canvas.right &&
    bounds.top >= canvas.top &&
    bounds.bottom <= canvas.bottom;
  const isOutsidePopover =
    bounds.right <= popover.left ||
    bounds.left >= popover.right ||
    bounds.bottom <= popover.top ||
    bounds.top >= popover.bottom;
  return isAtCandidate && isInsideCanvas && isOutsidePopover;
}

function _isUnobscuredPreview(
  _element: Element,
  { ordinal }: PreviewTarget,
): boolean {
  const map = window.__avandarE2EMap;
  if (!map || map.isMoving()) {
    return false;
  }
  const pin = Array.from(
    map.getCanvasContainer().querySelectorAll(".maplibregl-marker"),
  ).find((marker) => {
    return marker.textContent === String(ordinal);
  });
  if (!pin) {
    return false;
  }
  const bounds = pin.getBoundingClientRect();
  const sidePanels = document.querySelectorAll(
    '[aria-labelledby="gis-layers-panel-title"], [aria-labelledby="gis-inspector-title"]',
  );
  const isOutsideSideColumns = Array.from(sidePanels).every((panel) => {
    const panelBounds = panel.getBoundingClientRect();
    return (
      panelBounds.width === 0 ||
      panelBounds.height === 0 ||
      bounds.right <= panelBounds.left ||
      bounds.left >= panelBounds.right
    );
  });
  const canvasElement = map.getCanvas();
  const isUnobscured = [
    bounds.left + 1,
    bounds.left + bounds.width / 2,
    bounds.right - 1,
  ].every((x) => {
    return [
      bounds.top + 1,
      bounds.top + bounds.height / 2,
      bounds.bottom - 1,
    ].every((y) => {
      return document.elementFromPoint(x, y) === canvasElement;
    });
  });
  return isOutsideSideColumns && isUnobscured;
}

/** Verifies that a settled map shows a candidate's pin outside the dialog. */
export async function expectAddressPreview({
  dialog,
  candidate,
  ordinal,
}: PreviewTarget & { dialog: Locator }): Promise<void> {
  await expect
    .poll(async () => {
      const projected = await dialog.evaluate(_isVisiblePreview, {
        candidate,
        ordinal,
      });
      const unobscured = await dialog.evaluate(_isUnobscuredPreview, {
        candidate,
        ordinal,
      });
      return { projected, unobscured };
    })
    .toEqual({ projected: true, unobscured: true });
  await expect(dialog.getByText("Outside the current map view")).toHaveCount(0);
}
