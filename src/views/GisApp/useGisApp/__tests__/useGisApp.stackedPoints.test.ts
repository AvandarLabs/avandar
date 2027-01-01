// @vitest-environment happy-dom
/** How a click on stacked points is grouped by owning layer. */
import { describe, expect, it } from "vitest";
import { valueColumnId } from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/makeLayerSpecFromMapLayer/__tests__/makeLayerSpecFromMapLayer.fixtures";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import { makeTextAnnotationFeature } from "@/views/GisApp/tools/makeAnnotationFeatureHelpers";
import {
  getGroupedIds,
  makeHit,
  renderStackedLayers,
} from "./useGisApp.stackedPoints.fixtures";

/** Clicks an annotation drawn over one of layer A's points. */
function _clickAnnotationOverPoint() {
  const stack = renderStackedLayers();
  const annotation = makeTextAnnotationFeature([10, 10], "Goma");
  stack.click(
    {
      renderedLayerId: MapLayerIds.annotationSymbolLayer,
      feature: {
        type: "Feature",
        properties: { id: annotation.id },
        geometry: { type: "Point", coordinates: [10, 10] },
      },
    },
    [stack.hitA(0)],
  );
  return { ...stack, annotation };
}

describe("useGisApp stacked point clicks", () => {
  it("orders the groups by first hit, not by saved layer order", () => {
    const stack = renderStackedLayers();

    stack.click(stack.hitA(0), [stack.hitB(0), stack.hitA(1)]);

    expect(getGroupedIds(stack)).toEqual([
      [stack.a.id, [0, 1]],
      [stack.b.id, [0]],
    ]);
  });

  it("groups a MultiPoint on top of a Point", () => {
    const stack = renderStackedLayers();
    const hit = stack.hitA(0);
    const multiPointHit = {
      ...hit,
      feature: {
        ...hit.feature,
        geometry: {
          type: "MultiPoint" as const,
          coordinates: [
            [10, 10],
            [11, 11],
          ],
        },
      },
    };

    stack.click(multiPointHit, [stack.hitB(0)]);

    expect(getGroupedIds(stack)).toEqual([
      [stack.a.id, [0]],
      [stack.b.id, [0]],
    ]);
  });

  it("collapses repeated copies of a row within one layer", () => {
    const stack = renderStackedLayers();

    stack.click(stack.hitA(0), [stack.hitA(0), stack.hitA(1), stack.hitA(1)]);

    expect(getGroupedIds(stack)).toEqual([[stack.a.id, [0, 1]]]);
  });

  it("keeps every hit that has no id", () => {
    const stack = renderStackedLayers();

    stack.click(stack.hitA(), [stack.hitA()]);

    expect(getGroupedIds(stack)).toEqual([
      [stack.a.id, [undefined, undefined]],
    ]);
  });

  it("leaves annotation and unknown paint out of the groups", () => {
    const stack = renderStackedLayers();
    const annotationHit = makeHit({
      renderedLayerId: MapLayerIds.annotationSymbolLayer,
      id: 5,
    });
    const unknownHit = makeHit({ renderedLayerId: "unknown", id: 6 });

    stack.click(stack.hitA(0), [stack.hitA(1), annotationHit, unknownHit]);

    expect(getGroupedIds(stack)).toEqual([[stack.a.id, [0, 1]]]);
  });

  it("selects the top hit's layer for grouped rows", () => {
    const { result, b, hitA, hitB, click } = renderStackedLayers();

    click(hitB(0), [hitA(0)]);

    expect(result.current.selectedLayerId).toBe(b.id);
  });

  it("opens the inspector for grouped rows", () => {
    const { result, hitA, hitB, click } = renderStackedLayers();

    click(hitA(0), [hitB(0)]);

    expect(result.current.isInspectorOpen).toBe(true);
  });

  it("selects no single feature when several rows share the click", () => {
    const { result, hitA, hitB, click } = renderStackedLayers();

    click(hitA(0), [hitB(0)]);

    expect(result.current.selectedFeature).toBeUndefined();
  });

  it("selects no cluster when several rows share the click", () => {
    const { result, hitA, hitB, click } = renderStackedLayers();

    click(hitA(0), [hitB(0)]);

    expect(result.current.selectedCluster).toBeUndefined();
  });

  it("groups overlapping proportional symbols with another layer", () => {
    const stack = renderStackedLayers({
      type: "proportionalSymbol",
      value: valueColumnId,
      minRadius: 4,
      maxRadius: 24,
      scale: "sqrt",
      color: { type: "single", color: "#ef4444" },
      stroke: { width: 1, color: "#ffffff" },
    });

    stack.click(stack.hitA(0), [stack.hitA(1), stack.hitB(0)]);

    expect(getGroupedIds(stack)).toEqual([
      [stack.a.id, [0, 1]],
      [stack.b.id, [0]],
    ]);
  });

  it("opens a lone unclustered point directly", () => {
    const { result, hitB, click } = renderStackedLayers();

    click(hitB(0));

    expect(result.current.selectedFeature?.id).toBe(0);
  });

  it("opens one row directly when the click hits two copies of it", () => {
    const { result, hitB, click } = renderStackedLayers();

    click(hitB(0), [hitB(0)]);

    expect(result.current.pointResults).toBeUndefined();
  });

  it("opens row zero when the click hits two copies of it", () => {
    const { result, hitB, click } = renderStackedLayers();

    click(hitB(0), [hitB(0)]);

    expect(result.current.selectedFeature?.id).toBe(0);
  });

  it("selects the unclustered owner's layer for a single row", () => {
    const { result, b, hitB, click } = renderStackedLayers();

    click(hitB(0), [hitB(0)]);

    expect(result.current.selectedLayerId).toBe(b.id);
  });

  it("opens annotation settings for an annotation over a data point", () => {
    const { result, annotation } = _clickAnnotationOverPoint();

    expect(result.current.selectedAnnotationFeatureId).toBe(annotation.id);
  });

  it("shows no grouped results for an annotation over a data point", () => {
    const { result } = _clickAnnotationOverPoint();

    expect(result.current.pointResults).toBeUndefined();
  });

  it("keeps the inspector closed for an annotation over a data point", () => {
    const { result } = _clickAnnotationOverPoint();

    expect(result.current.isInspectorOpen).toBe(false);
  });
});
