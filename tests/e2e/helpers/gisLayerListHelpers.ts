import { expect } from "@playwright/test";
import { LONG_WAIT } from "./timeouts";
import type { Locator, Page } from "@playwright/test";

/** The Layers panel row for the layer named `layerName`. */
export function layerRow({
  page,
  layerName,
}: {
  page: Page;
  layerName: string;
}): Locator {
  return page
    .getByRole("region", { name: "Layers" })
    .getByRole("listitem")
    .filter({ has: page.getByText(layerName, { exact: true }) });
}

/** The source id of a layer's GeoJSON on the live MapLibre map. */
export async function readLayerSourceId({
  page,
  layerName,
}: {
  page: Page;
  layerName: string;
}): Promise<string | undefined> {
  const describedBy = await layerRow({ page, layerName })
    .getByRole("button", { name: `Reorder layer ${layerName}` })
    .getAttribute("aria-describedby");
  const layerId = describedBy?.match(/^layer-(.+)-drag-instructions$/)?.[1];
  return layerId ? `ava-map-source-${layerId}` : undefined;
}

/** Features in the layer's GeoJSON source, read off the live MapLibre map. */
export async function readLayerFeatureCount({
  page,
  layerName,
}: {
  page: Page;
  layerName: string;
}): Promise<number | undefined> {
  const sourceId = await readLayerSourceId({ page, layerName });
  if (!sourceId) {
    return undefined;
  }
  return page.evaluate((id) => {
    const source = window.__avandarE2EMap?.getStyle()?.sources[id];
    if (
      !source ||
      source.type !== "geojson" ||
      typeof source.data !== "object"
    ) {
      return undefined;
    }
    return (source.data as GeoJSON.FeatureCollection).features.length;
  }, sourceId);
}

/** Polls the layer's GeoJSON feature count until it equals `featureCount`. */
export async function expectFeatureCount({
  page,
  layerName,
  featureCount,
}: {
  page: Page;
  layerName: string;
  featureCount: number;
}): Promise<void> {
  await expect
    .poll(
      async () => {
        return await readLayerFeatureCount({ page, layerName });
      },
      { timeout: LONG_WAIT },
    )
    .toBe(featureCount);
}
