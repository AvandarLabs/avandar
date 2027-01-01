import { beforeEach, describe, expect, it, vi } from "vitest";
import { MapInstanceHelpers } from "../MapInstanceHelpers";

const mapLibreMapMock = {
  getSource: vi.fn(),
  easeTo: vi.fn(),
};

describe("MapInstanceHelpers.zoomToCluster", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("eases the camera to the cluster's expansion zoom", async () => {
    const getClusterExpansionZoom = vi.fn().mockResolvedValue(12);
    mapLibreMapMock.getSource.mockReturnValue({ getClusterExpansionZoom });

    MapInstanceHelpers.zoomToCluster(mapLibreMapMock as never, {
      sourceId: "ava-map-source-clinics",
      clusterId: 42,
      coordinates: [-73.9, 40.7],
    });

    await vi.waitFor(() => {
      expect(getClusterExpansionZoom).toHaveBeenCalledWith(42);
    });
    expect(mapLibreMapMock.easeTo).toHaveBeenCalledWith({
      center: [-73.9, 40.7],
      zoom: 12,
    });
  });

  it("does nothing when the source cannot expand clusters", async () => {
    mapLibreMapMock.getSource.mockReturnValue(undefined);

    await MapInstanceHelpers.zoomToCluster(mapLibreMapMock as never, {
      sourceId: "ava-map-source-clinics",
      clusterId: 42,
      coordinates: [-73.9, 40.7],
    });

    expect(mapLibreMapMock.easeTo).not.toHaveBeenCalled();
  });

  it("rejects the returned promise so a caller can surface the failure", async () => {
    const getClusterExpansionZoom = vi
      .fn()
      .mockRejectedValue(new Error("network down"));
    mapLibreMapMock.getSource.mockReturnValue({ getClusterExpansionZoom });

    await expect(
      MapInstanceHelpers.zoomToCluster(mapLibreMapMock as never, {
        sourceId: "ava-map-source-clinics",
        clusterId: 42,
        coordinates: [-73.9, 40.7],
      }),
    ).rejects.toThrow("network down");
    expect(mapLibreMapMock.easeTo).not.toHaveBeenCalled();
  });
});
