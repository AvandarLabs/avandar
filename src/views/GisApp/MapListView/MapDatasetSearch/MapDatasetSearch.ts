import { z } from "zod";

/**
 * Reads an optional dataset id from Maps list search params.
 *
 * Use it wherever a Maps URL may preselect a dataset, such as opening the
 * list from a dataset page.
 */
export const MapDatasetSearch = z.object({
  datasetId: z.uuid().optional().catch(undefined),
});
