import { Marker } from "maplibre-gl";
import chromeCss from "@/views/GisApp/shell/MapShell/MapShell.module.css";
import { AddressPreviewGeometry } from "./AddressPreviewGeometry/AddressPreviewGeometry";
import css from "./createAddressPreview.module.css";
import type {
  AddressPreview,
  AddressPreviewOptions,
} from "@/views/GisApp/places/PlaceTool.types";
import type { GeocodeCandidate } from "@sbfn/geocode/GeocoderProvider.types";
import type { Map as MapLibreMap } from "maplibre-gl";

/** Lowest zoom for telling nearby building, place and street pins apart. */
const CLOSE_MATCH_ZOOM = 14;

type Preview = {
  map: MapLibreMap;
  marker: Marker;
  point: [number, number];
  precision: GeocodeCandidate["precision"];
  options: AddressPreviewOptions;
};

function _readView({ map, marker, options }: Preview): AddressPreviewGeometry {
  const element = map.getCanvas();
  const canvas = element.getBoundingClientRect();
  const markerSize = marker.getElement().getBoundingClientRect();
  const point = map.project(marker.getLngLat());
  return {
    element,
    canvas,
    marker: new DOMRect(
      canvas.left + point.x - markerSize.width / 2,
      canvas.top + point.y - markerSize.height / 2,
      markerSize.width,
      markerSize.height,
    ),
    avoid: options.avoidElement?.getBoundingClientRect(),
  };
}

function _getShowOffset(preview: Preview): [number, number] | undefined {
  try {
    return AddressPreviewGeometry.getOffset({
      geometry: _readView(preview),
      insets: preview.options.chromeInsetsRef?.current,
      padding: preview.map.getPadding(),
    });
  } catch {
    return undefined;
  }
}

function _shouldZoomIn({ map, precision }: Preview): boolean {
  // Zooming in on a district or city would overstate how exact its pin is.
  return (
    (precision === "building" ||
      precision === "place" ||
      precision === "street") &&
    map.getZoom() < CLOSE_MATCH_ZOOM
  );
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

function _observeChromeElements({
  chrome,
  resizeObserver,
  mutationObserver,
}: {
  chrome: Element;
  resizeObserver: ResizeObserver | undefined;
  mutationObserver: MutationObserver | undefined;
}): void {
  const wrappers = Array.from(chrome.children);
  const panels = wrappers.flatMap((wrapper) => {
    return Array.from(wrapper.children);
  });
  // The Layers column stretches even when its actual panel changes height.
  [chrome, ...wrappers, ...panels].forEach((element) => {
    resizeObserver?.observe(element);
    mutationObserver?.observe(element, {
      childList: element === chrome || wrappers.includes(element),
      attributes: true,
      attributeFilter: ["style", "class", "hidden"],
    });
  });
}

function _observeChromeLayout({
  chrome,
  update,
}: {
  chrome: Element;
  update: () => void;
}): () => void {
  const resizeObserver =
    typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(update)
      : undefined;
  let isDisposed = false;
  const refreshTargets = () => {
    resizeObserver?.disconnect();
    mutationObserver?.disconnect();
    _observeChromeElements({ chrome, resizeObserver, mutationObserver });
  };
  const mutationObserver =
    typeof MutationObserver !== "undefined"
      ? new MutationObserver((records) => {
          if (!isDisposed) {
            if (
              records.some((record) => {
                return record.type === "childList";
              })
            ) {
              refreshTargets();
            }
            update();
          }
        })
      : undefined;
  const cleanup = () => {
    isDisposed = true;
    resizeObserver?.disconnect();
    mutationObserver?.disconnect();
  };
  try {
    refreshTargets();
  } catch (error) {
    cleanup();
    throw error;
  }
  return cleanup;
}

function _observeChrome({
  map,
  update,
}: {
  map: MapLibreMap;
  update: () => void;
}): () => void {
  const chrome = map
    .getCanvas()
    .closest(`.${chromeCss.mapShellSurface}`)
    ?.querySelector(`.${chromeCss.mapShellChrome}`);
  return chrome ? _observeChromeLayout({ chrome, update }) : () => {};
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
  const stopObserving: Array<() => void> = [];
  const listeners = [
    { type: "move", listener: update },
    { type: "resize", listener: update },
    { type: "remove", listener: onRemove },
  ] as const;
  const unsubscribe = () => {
    stopObserving.forEach((stop) => {
      stop();
    });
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
    stopObserving.push(
      _observePopover({ element: options.avoidElement, update }),
    );
    stopObserving.push(_observeChrome({ map, update }));
    if (options.subscribeToChromeInsets) {
      stopObserving.push(options.subscribeToChromeInsets(update));
    }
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
  let inView = AddressPreviewGeometry.isVisible(_readView(preview));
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
          publish(AddressPreviewGeometry.isVisible(_readView(preview)));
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
            ...(_shouldZoomIn(preview) ? { zoom: CLOSE_MATCH_ZOOM } : {}),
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
      return _createLivePreview({
        map,
        marker,
        point,
        precision: candidate.precision,
        options,
      });
    } catch {
      if (marker) {
        _removeMarker(marker);
      }
    }
  }
  return { inView: false, show: () => {}, clear: () => {} };
}
