import type { MapChromeInsets } from "@/views/GisApp/shell/useMapChromeInsets/useMapChromeInsets";
import type { Map as MapLibreMap } from "maplibre-gl";

/** Canvas, projected marker and dialog measurements for an address preview. */
export type AddressPreviewGeometry = {
  element: HTMLCanvasElement;
  canvas: DOMRect;
  marker: DOMRect;
  avoid: DOMRect | undefined;
};

function _intersects({
  first,
  second,
}: {
  first: DOMRect;
  second: DOMRect;
}): boolean {
  return (
    first.left < second.right &&
    first.right > second.left &&
    first.top < second.bottom &&
    first.bottom > second.top
  );
}

function _isMarkerExposed({
  element,
  marker,
}: AddressPreviewGeometry): boolean {
  const document = element.ownerDocument;
  if (!element.isConnected || typeof document.elementFromPoint !== "function") {
    // Detached canvases still have a deterministic geometric preview result.
    return true;
  }
  const insetX = Math.min(1, marker.width / 2);
  const insetY = Math.min(1, marker.height / 2);
  // The noninteractive marker lets hit testing reach the map or its chrome.
  const samplesX = [
    marker.left + insetX,
    marker.left + marker.width / 2,
    marker.right - insetX,
  ];
  const samplesY = [
    marker.top + insetY,
    marker.top + marker.height / 2,
    marker.bottom - insetY,
  ];
  return samplesX.every((x) => {
    return samplesY.every((y) => {
      return document.elementFromPoint(x, y) === element;
    });
  });
}

/** Checks whether the projected address pin is actually visible on the map. */
export function isAddressPreviewVisible(
  geometry: AddressPreviewGeometry,
): boolean {
  const { canvas, marker, avoid } = geometry;
  return (
    canvas.width > 0 &&
    canvas.height > 0 &&
    marker.width > 0 &&
    marker.height > 0 &&
    marker.left >= canvas.left &&
    marker.right <= canvas.right &&
    marker.top >= canvas.top &&
    marker.bottom <= canvas.bottom &&
    (!avoid || !_intersects({ first: marker, second: avoid })) &&
    _isMarkerExposed(geometry)
  );
}

function _getSafeCanvas({
  canvas,
  element,
  insets,
}: {
  canvas: DOMRect;
  element: HTMLCanvasElement;
  insets: MapChromeInsets | undefined;
}): DOMRect {
  if (!insets) {
    return canvas;
  }
  // The shell's first grid column occupies the physical right in RTL.
  const isRtl = getComputedStyle(element).direction === "rtl";
  const left = isRtl ? insets.right : insets.left;
  const right = isRtl ? insets.left : insets.right;
  return new DOMRect(
    canvas.left + Math.min(left, canvas.width),
    canvas.top + Math.min(insets.top, canvas.height),
    Math.max(0, canvas.width - left - right),
    Math.max(0, canvas.height - insets.top - insets.bottom),
  );
}

function _getExposedAreas({
  canvas,
  avoid,
}: {
  canvas: DOMRect;
  avoid: DOMRect;
}): DOMRect[] {
  // Each rectangle is the space along one side of the open popover.
  return [
    new DOMRect(
      canvas.left,
      canvas.top,
      Math.max(0, avoid.left - canvas.left),
      canvas.height,
    ),
    new DOMRect(
      Math.min(canvas.right, avoid.right),
      canvas.top,
      Math.max(0, canvas.right - avoid.right),
      canvas.height,
    ),
    new DOMRect(
      canvas.left,
      canvas.top,
      canvas.width,
      Math.max(0, avoid.top - canvas.top),
    ),
    new DOMRect(
      canvas.left,
      Math.min(canvas.bottom, avoid.bottom),
      canvas.width,
      Math.max(0, canvas.bottom - avoid.bottom),
    ),
  ];
}

function _getExposedCanvas({
  canvas,
  marker,
  avoid,
}: Pick<AddressPreviewGeometry, "canvas" | "marker" | "avoid">): DOMRect {
  if (canvas.width < marker.width || canvas.height < marker.height) {
    return canvas;
  }
  const centeredMarker = new DOMRect(
    canvas.left + (canvas.width - marker.width) / 2,
    canvas.top + (canvas.height - marker.height) / 2,
    marker.width,
    marker.height,
  );
  if (!avoid || !_intersects({ first: centeredMarker, second: avoid })) {
    return canvas;
  }
  const areas = _getExposedAreas({ canvas, avoid });
  return (
    areas
      .filter((area) => {
        return area.width >= marker.width && area.height >= marker.height;
      })
      .sort((first, second) => {
        return second.width * second.height - first.width * first.height;
      })[0] ?? canvas
  );
}

/** Computes a camera offset into the chrome-safe area for Show on map. */
export function getAddressPreviewOffset({
  geometry,
  insets,
  padding,
}: {
  geometry: AddressPreviewGeometry;
  insets: MapChromeInsets | undefined;
  padding: ReturnType<MapLibreMap["getPadding"]>;
}): [number, number] | undefined {
  const { canvas, element, marker, avoid } = geometry;
  if (canvas.width <= 0 || canvas.height <= 0) {
    return undefined;
  }
  const safeCanvas = _getSafeCanvas({ canvas, element, insets });
  const exposed = _getExposedCanvas({ canvas: safeCanvas, marker, avoid });
  if (exposed.width < marker.width || exposed.height < marker.height) {
    return undefined;
  }
  // MapLibre defines offsets relative to its (potentially padded) center.
  const { left = 0, right = 0, top = 0, bottom = 0 } = padding;
  const centerX = Math.max(
    0,
    Math.min(canvas.width, (canvas.width + left - right) / 2),
  );
  const centerY = Math.max(
    0,
    Math.min(canvas.height, (canvas.height + top - bottom) / 2),
  );
  return [
    exposed.left - canvas.left + exposed.width / 2 - centerX,
    exposed.top - canvas.top + exposed.height / 2 - centerY,
  ];
}
