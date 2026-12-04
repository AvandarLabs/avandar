import { createCatalogFitRunner } from "./createCatalogFitRunner";
import { makeCatalogFixtureCheck } from "./makeCatalogFitFixturesFromContracts";
import type { StockFixtureCheckOptions } from "./makeCatalogFitFixturesFromContracts";

self.onmessage = (
  event: MessageEvent<{
    revision: string;
    descriptors: Array<{ id: string; options: StockFixtureCheckOptions }>;
    chunkSize?: number;
  }>,
) => {
  const { revision, descriptors, chunkSize } = event.data;
  const runner = createCatalogFitRunner({
    chunkSize,
    onUpdate: (snapshot) => {
      return self.postMessage(snapshot);
    },
  });
  runner.start({
    revision,
    fixtures: descriptors.map(({ id, options }) => {
      return {
        ...makeCatalogFixtureCheck(options),
        id,
      };
    }),
  });
};
