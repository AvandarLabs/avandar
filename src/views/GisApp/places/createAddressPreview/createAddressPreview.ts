import { Marker } from "maplibre-gl";
import css from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/AddressSearchResults.module.css";
import type {
  AddressPreview,
  AddressPreviewOptions,
} from "@/views/GisApp/places/PlaceTool.types";
import type { MapChromeInsets } from "@/views/GisApp/shell/useMapChromeInsets/useMapChromeInsets";
import type { GeocodeCandidate } from "@sbfn/geocode/GeocoderProvider.types";
import type { Map as MapLibreMap } from "maplibre-gl";

type Preview = {
  map: MapLibreMap;
  marker: Marker;
  point: [number, number];
  options: AddressPreviewOptions;
};

type PreviewView = {
  canvas: DOMRect;
  safeCanvas: DOMRect;
  marker: DOMRect;
  avoid: DOMRect | undefined;
};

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

function _readView({ map, marker, options }: Preview): PreviewView {
  const element = map.getCanvas();
  const canvas = element.getBoundingClientRect();
  const markerSize = marker.getElement().getBoundingClientRect();
  const point = map.project(marker.getLngLat());
  return {
    canvas,
    safeCanvas: _getSafeCanvas({
      canvas,
      element,
      insets: options.chromeInsetsRef?.current,
    }),
    marker: new DOMRect(
      canvas.left + point.x - markerSize.width / 2,
      canvas.top + point.y - markerSize.height / 2,
      markerSize.width,
      markerSize.height,
    ),
    avoid: options.avoidElement?.getBoundingClientRect(),
  };
}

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

function _isInView({
  safeCanvas: canvas,
  marker,
  avoid,
}: PreviewView): boolean {
  return (
    canvas.width > 0 &&
    canvas.height > 0 &&
    marker.width > 0 &&
    marker.height > 0 &&
    marker.left >= canvas.left &&
    marker.right <= canvas.right &&
    marker.top >= canvas.top &&
    marker.bottom <= canvas.bottom &&
    (!avoid || !_intersects({ first: marker, second: avoid }))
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
  safeCanvas: canvas,
  marker,
  avoid,
}: PreviewView): DOMRect {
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

function _getShowOffset(preview: Preview): [number, number] | undefined {
  try {
    const view = _readView(preview);
    const { canvas } = view;
    if (canvas.width <= 0 || canvas.height <= 0) {
      return undefined;
    }
    const exposed = _getExposedCanvas(view);
    if (
      exposed.width < view.marker.width ||
      exposed.height < view.marker.height
    ) {
      return undefined;
    }
    // MapLibre defines offsets relative to its (potentially padded) center.
    const {
      left = 0,
      right = 0,
      top = 0,
      bottom = 0,
    } = preview.map.getPadding();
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
  } catch {
    return undefined;
  }
}

function _createMarker(ordinal: number): Marker {
  const element = document.createElement("div");
  element.className = css.addressPreviewMarker!;
  element.textContent = String(ordinal);
  element.setAttribute("aria-hidden", "true");
  return new Marker({ element, draggable: false });
}

function _observePopover({
  element,
  update,
}: {
  element: Element | undefined;
  update: () => void;
}): () => void {
  const resizeObserver =
    element && typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(update)
      : undefined;
  const positionObserver =
    element && typeof MutationObserver !== "undefined"
      ? new MutationObserver(update)
      : undefined;
  const cleanup = () => {
    resizeObserver?.disconnect();
    positionObserver?.disconnect();
  };
  try {
    if (element) {
      resizeObserver?.observe(element);
      // Floating UI can change top/left without changing dialog dimensions.
      positionObserver?.observe(element, {
        attributes: true,
        attributeFilter: ["style"],
      });
    }
  } catch (error) {
    cleanup();
    throw error;
  }
  return cleanup;
}

function _subscribeToView({
  map,
  options,
  update,
  onRemove,
}: Pick<Preview, "map" | "options"> & {
  update: () => void;
  onRemove: () => void;
}): () => void {
  let stopObservingPopover: (() => void) | undefined;
  let unsubscribeFromChrome: (() => void) | undefined;
  const listeners = [
    { type: "move", listener: update },
    { type: "resize", listener: update },
    { type: "remove", listener: onRemove },
  ] as const;
  const unsubscribe = () => {
    stopObservingPopover?.();
    unsubscribeFromChrome?.();
    listeners.forEach(({ type, listener }) => {
      try {
        map.off(type, listener);
      } catch {
        // The map may already be gone.
      }
    });
  };
  try {
    listeners.forEach(({ type, listener }) => {
      map.on(type, listener);
    });
    stopObservingPopover = _observePopover({
      element: options.avoidElement,
      update,
    });
    unsubscribeFromChrome = options.subscribeToChromeInsets?.(update);
  } catch (error) {
    unsubscribe();
    throw error;
  }
  return unsubscribe;
}

function _removeMarker(marker: Marker): void {
  try {
    marker.remove();
  } catch {
    marker.getElement().remove();
  }
}

function _createViewTracker(preview: Preview) {
  let inView = _isInView(_readView(preview));
  let isDisposed = false;
  const publish = (visible: boolean) => {
    if (!isDisposed && inView !== visible) {
      inView = visible;
      preview.options.onViewChange?.(visible);
    }
  };
  return {
    get inView() {
      return inView;
    },
    get isDisposed() {
      return isDisposed;
    },
    update: () => {
      if (!isDisposed) {
        try {
          publish(_isInView(_readView(preview)));
        } catch {
          publish(false);
        }
      }
    },
    hide: () => {
      publish(false);
    },
    dispose: () => {
      isDisposed = true;
      inView = false;
    },
  };
}

function _createLivePreview(preview: Preview): AddressPreview {
  const { map, marker, point, options } = preview;
  const view = _createViewTracker(preview);
  const clear = () => {
    if (!view.isDisposed) {
      view.dispose();
      unsubscribe();
      _removeMarker(marker);
    }
  };
  const onRemove = () => {
    view.hide();
    clear();
  };
  const unsubscribe = _subscribeToView({
    map,
    options,
    update: view.update,
    onRemove,
  });
  return {
    get inView() {
      return view.inView;
    },
    clear,
    show: () => {
      if (!view.isDisposed) {
        try {
          map.easeTo({
            center: point,
            offset: _getShowOffset(preview) ?? [0, 0],
          });
        } catch {
          onRemove();
        }
      }
    },
  };
}

/** Creates a temporary numbered pin for usePlaceTool's address preview. */
export function createAddressPreview(
  map: MapLibreMap | undefined,
  candidate: GeocodeCandidate,
  ordinal: number,
  options: AddressPreviewOptions = {},
): AddressPreview {
  if (map) {
    let marker: Marker | undefined;
    try {
      marker = _createMarker(ordinal);
      const point: [number, number] = [candidate.longitude, candidate.latitude];
      marker.setLngLat(point).addTo(map);
      return _createLivePreview({ map, marker, point, options });
    } catch {
      if (marker) {
        _removeMarker(marker);
      }
    }
  }
  return { inView: false, show: () => {}, clear: () => {} };
}
