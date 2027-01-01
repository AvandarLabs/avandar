import { z } from "zod";
import { DataPageTypes } from "$/models/DataPage/DataPageType/DataPageType";

/** Validates list controls in the address, ignoring unsupported values. */
export const DataPageListSearchSchema = z.object({
  sort: z.enum(["title", "edited"]).optional().catch(undefined),
  order: z.enum(["asc", "desc"]).optional().catch(undefined),
  type: z.enum(DataPageTypes).optional().catch(undefined),
});

/** Address state used by the page list controls. */
export type DataPageListSearch = z.infer<typeof DataPageListSearchSchema>;
