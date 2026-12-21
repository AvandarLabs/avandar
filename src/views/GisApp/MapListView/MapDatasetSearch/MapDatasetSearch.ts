import { z } from "zod";

/**
 * Search-parameter schema for the Maps list route. Keeps a valid UUID
 * `datasetId` to offer preselected map creation, and falls back to `undefined`
 * for missing, malformed, or non-scalar values.
 */
export const MapDatasetSearch = z.object({
  datasetId: z.uuid().optional().catch(undefined),
});
