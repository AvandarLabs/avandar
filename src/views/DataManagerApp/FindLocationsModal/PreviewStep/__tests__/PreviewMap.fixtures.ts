/** A stand-in for MapLibre that keeps a camera, sources and layers. */

/** Where a fake map looks. */
export type FakeCamera = { center: [number, number]; zoom: number };

/** What a test can read from a fake map. */
export type FakeMap = {
  camera: FakeCamera;
  sources: Map<string, { data: GeoJSON.FeatureCollection }>;
  layers: Set<string>;
};

/** The maps that exist now: made, and not yet removed. */
export const liveMaps: FakeMap[] = [];

const CONTROL = { enable: () => {}, disable: () => {} };

/** The event methods, and `emit` to send an event to what listens. */
function _makeEvents() {
  const handlers = new Map<string, Set<() => void>>();
  return {
    emit: (type: string): void => {
      handlers.get(type)?.forEach((handler) => {
        handler();
      });
    },
    clear: (): void => {
      handlers.clear();
    },
    on: (type: string, handler: () => void): void => {
      handlers.set(type, (handlers.get(type) ?? new Set()).add(handler));
    },
    off: (type: string, handler: () => void): void => {
      handlers.get(type)?.delete(handler);
    },
  };
}

/** The camera methods. As in MapLibre, a move applies to `map.camera`. */
function _makeCameraMethods(
  options: Readonly<{ map: FakeMap; emit: (type: string) => void }>,
) {
  const { emit, map } = options;
  const jumpTo = (camera: FakeCamera): void => {
    map.camera = camera;
    emit("moveend");
  };
  return {
    jumpTo,
    getZoom: () => {
      return map.camera.zoom;
    },
    getCenter: () => {
      const [lng, lat] = map.camera.center;
      return { lng, lat };
    },
    fitBounds: ([southWest, northEast]: [
      [number, number],
      [number, number],
    ]): void => {
      jumpTo({
        center: [
          (southWest[0] + northEast[0]) / 2,
          (southWest[1] + northEast[1]) / 2,
        ],
        zoom: 7,
      });
    },
  };
}

/** The source and layer methods the canvas draws a spec with. */
function _makeDrawingMethods(map: FakeMap) {
  return {
    addSource: (id: string, source: { data: GeoJSON.FeatureCollection }) => {
      map.sources.set(id, source);
    },
    getSource: (id: string) => {
      const source = map.sources.get(id);
      return (
        source && {
          ...source,
          setData: (data: GeoJSON.FeatureCollection) => {
            source.data = data;
          },
        }
      );
    },
    removeSource: (id: string) => {
      map.sources.delete(id);
    },
    addLayer: (layer: { id: string }) => {
      map.layers.add(layer.id);
    },
    getLayer: (id: string) => {
      return map.layers.has(id) ? { id } : undefined;
    },
    removeLayer: (id: string) => {
      map.layers.delete(id);
    },
  };
}

/** What the canvas calls that changes nothing a test reads. */
function _makeInertMethods() {
  const ignore = () => {};
  return {
    dragPan: CONTROL,
    boxZoom: CONTROL,
    doubleClickZoom: CONTROL,
    getCanvas: () => {
      return document.createElement("canvas");
    },
    addControl: ignore,
    moveLayer: ignore,
    resize: ignore,
    setStyle: ignore,
    setPaintProperty: ignore,
    setLayoutProperty: ignore,
  };
}

/** Makes one map. Its style finishes loading only after the map exists. */
function _makeFakeMap({ center, zoom }: FakeCamera): FakeMap {
  const events = _makeEvents();
  const map: FakeMap = {
    camera: { center, zoom },
    sources: new Map(),
    layers: new Set(),
  };
  Object.assign(
    map,
    _makeCameraMethods({ map, emit: events.emit }),
    _makeDrawingMethods(map),
    _makeInertMethods(),
    {
      on: events.on,
      off: events.off,
      remove: () => {
        events.clear();
        liveMaps.splice(liveMaps.indexOf(map), 1);
      },
    },
  );
  liveMaps.push(map);
  setTimeout(() => {
    events.emit("style.load");
  }, 0);
  return map;
}

/** The parts of the `maplibre-gl` module the canvas uses. */
export const fakeMapLibreModule: {
  /** Makes a map. `new` hands back the object it returns. */
  Map: (camera: FakeCamera) => FakeMap;
  /** The zoom buttons, which draw nothing here. */
  NavigationControl: () => void;
} = {
  // `new` needs a function expression, which an arrow is not.
  Map: function FakeMapConstructor(camera: FakeCamera): FakeMap {
    return _makeFakeMap(camera);
  },
  NavigationControl: function FakeNavigationControl(): void {},
};
