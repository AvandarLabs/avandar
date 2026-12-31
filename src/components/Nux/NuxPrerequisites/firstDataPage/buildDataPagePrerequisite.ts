import type { NuxPrerequisite } from "@/components/Nux/NuxPrerequisites/NuxPrerequisite.types";

/**
 * Catch-up prerequisite for the build_data_page milestone.
 *
 * Returns true when the workspace already has at least one data page.
 */
export const buildDataPagePrerequisite: NuxPrerequisite = {
  milestoneKey: "build_data_page",
  completionEvent: "data_page.created",
  isSatisfied: (facts) => {
    return facts.hasDataPage;
  },
};
