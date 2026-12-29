import { createUsePuck } from "@puckeditor/core";
import type { AvaPageConfig } from "@/views/DashboardApp/AvaPage/AvaPage.types";

/** Use dashboard puck available to dashboard editor view callers. */
export const useDashboardPuck = createUsePuck<AvaPageConfig>();
