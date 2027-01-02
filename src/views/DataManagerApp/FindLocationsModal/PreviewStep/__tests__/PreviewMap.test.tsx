import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, waitFor } from "@/test-utils";
import { liveMaps } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/__tests__/PreviewMap.fixtures";
import { PreviewMap } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/PreviewMap/PreviewMap";
import type { FakeCamera } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/__tests__/PreviewMap.fixtures";
import type { PreviewResult } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/makePreviewResultFromChainAndCandidate/makePreviewResultFromChainAndCandidate";

const FRAME = { width: 586, height: 218 };
vi.mock("maplibre-gl", async () => {
  const { fakeMapLibreModule } =
    await import("@/views/DataManagerApp/FindLocationsModal/PreviewStep/__tests__/PreviewMap.fixtures");
  return { ...fakeMapLibreModule, default: fakeMapLibreModule };
});
vi.mock("@/views/GisApp/setUpMapLibre/setUpMapLibre", () => {
  return {};
});

function makeMatch(
  options: Readonly<{ latitude: number; longitude: number }>,
): PreviewResult {
  return {
    kind: "matched",
    addressKey: `${options.latitude},${options.longitude}`,
    sampleText: "1 Lantern Walk",
    label: "Example",
    precision: "address",
    ...options,
  };
}

const MISS: PreviewResult = {
  kind: "notFound",
  addressKey: "miss",
  sampleText: "3 Orphan Path",
};

const RESULTS = [
  makeMatch({ latitude: 40.25, longitude: -3.75 }),
  MISS,
  makeMatch({ latitude: 41.25, longitude: -4.75 }),
  makeMatch({ latitude: 40.75, longitude: -3.25 }),
];

/** Where a coordinate lands in the frame, in Web Mercator pixels. */
function projectToFrame(
  options: Readonly<{ coordinate: number[]; camera: FakeCamera }>,
): { x: number; y: number } {
  const { camera, coordinate } = options;
  const worldSize = 512 * 2 ** camera.zoom;
  const toWorld = ([longitude, latitude]: number[]) => {
    const radians = (latitude! * Math.PI) / 180;
    return {
      x: ((longitude! + 180) / 360) * worldSize,
      y: ((1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2) * worldSize,
    };
  };
  const point = toWorld(coordinate);
  const center = toWorld(camera.center);
  return {
    x: point.x - center.x + FRAME.width / 2,
    y: point.y - center.y + FRAME.height / 2,
  };
}

/** The pins the one live map draws, each with its place in the frame. */
async function getDrawnPins() {
  await waitFor(() => {
    expect(liveMaps[0]?.layers.has("find-locations-preview-pins")).toBe(true);
  });
  const [map, ...others] = liveMaps;
  expect(others).toHaveLength(0);
  const { features } = map!.sources.get("find-locations-preview")!.data;
  return features.map((feature) => {
    const { coordinates } = feature.geometry as GeoJSON.Point;
    return {
      number: feature.properties?.pinNumber as string,
      ...projectToFrame({ coordinate: coordinates, camera: map!.camera }),
    };
  });
}

describe("PreviewMap", () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(
      FRAME.width,
    );
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(
      FRAME.height,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ["once mounted", false],
    ["in Strict Mode", true],
  ])("draws every matched pin inside the frame, %s", async (_, isStrict) => {
    const preview = <PreviewMap results={RESULTS} />;
    render(isStrict ? <StrictMode>{preview}</StrictMode> : preview);

    const pins = await getDrawnPins();

    expect(
      pins.map((pin) => {
        return pin.number;
      }),
    ).toEqual(["1", "3", "4"]);
    pins.forEach(({ x, y }) => {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(FRAME.width);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(FRAME.height);
    });
    // The pins fill the frame, so the camera is not showing the whole world.
    const ys = pins.map((pin) => {
      return pin.y;
    });
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(100);
  });
});
