import { AddressPreviewChrome } from "./AddressPreviewChrome";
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

function _isVisible(geometry: AddressPreviewGeometry): boolean {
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
    AddressPreviewChrome.isMarkerExposed(geometry)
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

function _getAxisSamples({
  min,
  max,
  halfSize,
  edges,
}: {
  min: number;
  max: number;
  halfSize: number;
  edges: number[];
}): number[] {
  const start = min + halfSize;
  const end = max - halfSize;
  if (start > end) {
    return [];
  }
  const boundaries = Array.from(
    new Set([
      start,
      end,
      ...edges.filter((edge) => {
        return edge > start && edge < end;
      }),
    ]),
  ).sort((first, second) => {
    return first - second;
  });
  // Obstacle edges divide the axis into finitely many open intervals. Prefer
  // interval midpoints to boundaries so the pin has clearance where possible.
  const midpoints = boundaries.slice(1).map((boundary, index) => {
    return (boundaries[index]! + boundary) / 2;
  });
  return [...midpoints, ...boundaries];
}

function _markerAt({
  x,
  y,
  marker,
}: {
  x: number;
  y: number;
  marker: DOMRect;
}): DOMRect {
  return new DOMRect(
    x - marker.width / 2,
    y - marker.height / 2,
    marker.width,
    marker.height,
  );
}

// Limit candidate visibility checks if other overlays cover the map.
const MAX_FALLBACK_CANDIDATES = 64;

function _getFallbackCandidates({
  area,
  obstacles,
  marker,
}: {
  area: DOMRect;
  obstacles: DOMRect[];
  marker: DOMRect;
}): DOMRect[] {
  const halfWidth = marker.width / 2;
  const halfHeight = marker.height / 2;
  const xs = _getAxisSamples({
    min: area.left,
    max: area.right,
    halfSize: halfWidth,
    edges: obstacles.flatMap((obstacle) => {
      return [obstacle.left - halfWidth, obstacle.right + halfWidth];
    }),
  });
  const ys = _getAxisSamples({
    min: area.top,
    max: area.bottom,
    halfSize: halfHeight,
    edges: obstacles.flatMap((obstacle) => {
      return [obstacle.top - halfHeight, obstacle.bottom + halfHeight];
    }),
  });
  return xs.flatMap((x) => {
    return ys.map((y) => {
      return _markerAt({ x, y, marker });
    });
  });
}

function _findExposedMarker({
  geometry,
  area,
  obstacles,
}: {
  geometry: AddressPreviewGeometry;
  area: DOMRect;
  obstacles: DOMRect[];
}): DOMRect | undefined {
  const relevantObstacles = obstacles.filter((obstacle) => {
    return _intersects({ first: area, second: obstacle });
  });
  return _getFallbackCandidates({
    area,
    obstacles: relevantObstacles,
    marker: geometry.marker,
  })
    .filter((candidate) => {
      return !relevantObstacles.some((obstacle) => {
        return _intersects({ first: candidate, second: obstacle });
      });
    })
    .slice(0, MAX_FALLBACK_CANDIDATES)
    .find((candidate) => {
      return _isVisible({ ...geometry, marker: candidate });
    });
}

function _getDestination({
  geometry,
  insets,
}: {
  geometry: AddressPreviewGeometry;
  insets: MapChromeInsets | undefined;
}): DOMRect | undefined {
  const { canvas, element, marker, avoid } = geometry;
  if (
    canvas.width <= 0 ||
    canvas.height <= 0 ||
    marker.width <= 0 ||
    marker.height <= 0
  ) {
    return undefined;
  }
  const safeCanvas = _getSafeCanvas({ canvas, element, insets });
  const exposed = _getExposedCanvas({ canvas: safeCanvas, marker, avoid });
  const preferred = _markerAt({
    x: exposed.left + exposed.width / 2,
    y: exposed.top + exposed.height / 2,
    marker,
  });
  if (
    exposed.width >= marker.width &&
    exposed.height >= marker.height &&
    _isVisible({ ...geometry, marker: preferred })
  ) {
    return preferred;
  }
  const obstacles = AddressPreviewChrome.getObstacles(element);
  if (avoid) {
    obstacles.push(avoid);
  }
  // If a status card or other chrome occupies the preferred point, try real
  // open intervals within the safe area, then anywhere actually exposed.
  return (
    _findExposedMarker({ geometry, area: safeCanvas, obstacles }) ??
    _findExposedMarker({ geometry, area: canvas, obstacles })
  );
}

function _getOffset({
  geometry,
  insets,
  padding,
}: {
  geometry: AddressPreviewGeometry;
  insets: MapChromeInsets | undefined;
  padding: ReturnType<MapLibreMap["getPadding"]>;
}): [number, number] | undefined {
  const { canvas } = geometry;
  const destination = _getDestination({ geometry, insets });
  if (!destination) {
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
    destination.left - canvas.left + destination.width / 2 - centerX,
    destination.top - canvas.top + destination.height / 2 - centerY,
  ];
}

/** Calculates visibility and camera offsets for address previews. */
export const AddressPreviewGeometry = {
  /** Checks whether the projected address pin is visible on the map. */
  isVisible: _isVisible,
  /** Chooses a visible camera target, preferring the chrome-safe area. */
  getOffset: _getOffset,
};
