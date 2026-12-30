import { createUsePuck } from "@puckeditor/core";
import type { AvaPageConfig } from "@/views/DataPagesApp/AvaPage/AvaPage.types";

/** Use data page puck available to data page editor view callers. */
export const useDataPagePuck = createUsePuck<AvaPageConfig>();
