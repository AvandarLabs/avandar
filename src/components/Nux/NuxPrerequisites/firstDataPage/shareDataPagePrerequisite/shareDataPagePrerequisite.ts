import type { NuxPrerequisite } from "@/components/Nux/NuxPrerequisites/NuxPrerequisite.types";

/**
 * Catch-up prerequisite for the share_data_page milestone.
 *
 * Live completion is the first publish. Catch-up requires any data page in
 * the workspace whose `visibility` is no longer `draft`.
 */
export const shareDataPagePrerequisite: NuxPrerequisite = {
  milestoneKey: "share_data_page",
  completionEvent: "data_page.published",
  isSatisfied: (facts) => {
    return facts.hasPublishedDataPage;
  },
};
