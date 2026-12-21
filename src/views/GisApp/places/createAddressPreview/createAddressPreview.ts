import { Marker } from "maplibre-gl";
import css from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/AddressSearchResults.module.css";
import type { AddressPreview } from "@/views/GisApp/places/PlaceTool.types";
import type { GeocodeCandidate } from "@sbfn/geocode/GeocoderProvider.types";
import type { Map as MapLibreMap } from "maplibre-gl";

function _isInView({
  map,
  marker,
}: {
  map: MapLibreMap;
  marker: Marker;
}): boolean {
  const point = map.project(marker.getLngLat());
  const { clientWidth, clientHeight } = map.getCanvasContainer();
  return (
    point.x >= 0 &&
    point.x <= clientWidth &&
    point.y >= 0 &&
    point.y <= clientHeight
  );
}

function _createMarker(ordinal: number): Marker {
  const element = document.createElement("div");
  element.className = css.addressPreviewMarker!;
  element.textContent = String(ordinal);
  element.setAttribute("aria-hidden", "true");
  return new Marker({ element, draggable: false });
}

/** Creates a temporary numbered pin for usePlaceTool's address preview. */
export function createAddressPreview(
  map: MapLibreMap | undefined,
  candidate: GeocodeCandidate,
  ordinal: number,
): AddressPreview {
  const point: [number, number] = [candidate.longitude, candidate.latitude];
  let marker: Marker | undefined;
  let isCleared = false;
  const clear = () => {
    if (isCleared) {
      return;
    }
    isCleared = true;
    try {
      map?.off("remove", clear);
      marker?.remove();
    } catch {
      marker?.getElement().remove();
    }
  };
  let inView = false;
  if (map) {
    try {
      marker = _createMarker(ordinal);
      marker.setLngLat(point).addTo(map);
      map.on("remove", clear);
      inView = _isInView({ map, marker });
    } catch {
      clear();
    }
  }
  return {
    inView,
    clear,
    show: () => {
      if (!isCleared) {
        try {
          map?.easeTo({ center: point });
        } catch {
          clear();
        }
      }
    },
  };
}
