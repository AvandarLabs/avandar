import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { MapBounds } from "@/views/GisApp/layers/getBoundsFromFeatureCollection/getBoundsFromFeatureCollection";

/** Where the camera rests when there is nothing to frame. */
const WORLD_VIEW: AvaMapConfig.ViewState = { center: [0, 0], zoom: 1 };
/** MapLibre draws the world this many pixels wide at zoom 0. */
const WORLD_SIZE_AT_ZOOM_ZERO = 512;
/** Past this, a basemap shows a featureless background around one pin. */
const MAX_ZOOM = 14;
/** MapLibre's lower limit, which lets a wide or tall box fit a small map. */
const MIN_ZOOM = -2;
/** The highest latitude a Web Mercator map can show. */
const MAX_LATITUDE = 85.051129;

/** A longitude as a fraction of the world's width, from the west edge. */
function _toWorldX(longitude: number): number {
  return (longitude + 180) / 360;
}

/** A latitude as a fraction of the world's height, from the north edge. */
function _toWorldY(latitude: number): number {
  const clamped = Math.max(-MAX_LATITUDE, Math.min(MAX_LATITUDE, latitude));
  return (1 - Math.asinh(Math.tan((clamped * Math.PI) / 180)) / Math.PI) / 2;
}

/** The highest zoom at which `span` of the world fits in `pixels`. */
function _zoomToFit(options: { span: number; pixels: number }): number {
  const { pixels, span } = options;
  return span > 0
    ? Math.log2(Math.max(pixels, 1) / (span * WORLD_SIZE_AT_ZOOM_ZERO))
    : MAX_ZOOM;
}

/**
 * The camera that shows `bounds` inside a Web Mercator map of the given size,
 * kept `padding` pixels from each edge. Without bounds, it shows the world.
 */
export function makePreviewMapViewFromBounds(options: {
  bounds: MapBounds | undefined;
  width: number;
  height: number;
  padding: { x: number; y: number };
}): AvaMapConfig.ViewState {
  const { bounds, height, padding, width } = options;
  if (bounds === undefined) {
    return WORLD_VIEW;
  }
  const [[west, south], [east, north]] = bounds;
  const left = _toWorldX(west);
  const right = _toWorldX(east);
  const top = _toWorldY(north);
  const bottom = _toWorldY(south);
  const zoom = Math.min(
    MAX_ZOOM,
    _zoomToFit({ span: right - left, pixels: width - padding.x * 2 }),
    _zoomToFit({ span: bottom - top, pixels: height - padding.y * 2 }),
  );
  // The middle of the projected box, which sits north of the mean latitude.
  const centerY = (top + bottom) / 2;
  const centerLatitude =
    (Math.atan(Math.sinh(Math.PI * (1 - 2 * centerY))) * 180) / Math.PI;
  return {
    center: [(west + east) / 2, centerLatitude],
    zoom: Math.max(MIN_ZOOM, zoom),
  };
}
