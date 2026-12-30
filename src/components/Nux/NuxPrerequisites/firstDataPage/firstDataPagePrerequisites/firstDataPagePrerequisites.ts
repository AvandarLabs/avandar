import { addDatasetPrerequisite } from "@/components/Nux/NuxPrerequisites/firstDataPage/addDatasetPrerequisite";
import { buildDataPagePrerequisite } from "@/components/Nux/NuxPrerequisites/firstDataPage/buildDataPagePrerequisite";
import { runQueryPrerequisite } from "@/components/Nux/NuxPrerequisites/firstDataPage/runQueryPrerequisite/runQueryPrerequisite";
import { shareDataPagePrerequisite } from "@/components/Nux/NuxPrerequisites/firstDataPage/shareDataPagePrerequisite/shareDataPagePrerequisite";
import type { NuxPrerequisite } from "@/components/Nux/NuxPrerequisites/NuxPrerequisite.types";

/**
 * Prerequisite strategies for the first_data_page tutorial.
 *
 * Returns the ordered registry the judge iterates instead of switching on
 * milestone keys.
 */
export const FIRST_DATA_PAGE_PREREQUISITES: readonly NuxPrerequisite[] = [
  addDatasetPrerequisite,
  runQueryPrerequisite,
  buildDataPagePrerequisite,
  shareDataPagePrerequisite,
];
