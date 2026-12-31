import { describe, expect, it } from "vitest";
import { FIRST_DATA_PAGE_PREREQUISITES } from "@/components/Nux/NuxPrerequisites/firstDataPage/firstDataPagePrerequisites/firstDataPagePrerequisites";
import { FIRST_DATA_PAGE_MILESTONES } from "@/components/Nux/tutorials/firstDataPage/firstDataPage";

describe("FIRST_DATA_PAGE_PREREQUISITES", () => {
  it("aligns every milestone completionEvent with its strategy", () => {
    FIRST_DATA_PAGE_MILESTONES.forEach((milestone) => {
      const strategy = FIRST_DATA_PAGE_PREREQUISITES.find((prerequisite) => {
        return prerequisite.milestoneKey === milestone.key;
      });
      expect(strategy?.completionEvent).toBe(milestone.completionEvent);
    });
  });

  it("catch-up completes share_data_page only from a published dashboard", () => {
    const shareStrategy = FIRST_DATA_PAGE_PREREQUISITES.find((prerequisite) => {
      return prerequisite.milestoneKey === "share_data_page";
    });

    expect(shareStrategy?.completionEvent).toBe("data_page.published");
    expect(
      shareStrategy?.isSatisfied({
        hasDataset: false,
        hasDataPage: true,
        hasPublishedDataPage: false,
      }),
    ).toBe(false);
    expect(
      shareStrategy?.isSatisfied({
        hasDataset: false,
        hasDataPage: true,
        hasPublishedDataPage: true,
      }),
    ).toBe(true);
  });
});
