import { NuxAnchors } from "@/components/Nux/NuxAnchors/NuxAnchors";
import { FIRST_DATA_PAGE_MILESTONES } from "@/components/Nux/tutorials/firstDataPage/firstDataPage";
import { getVisibleNuxSteps } from "@/components/Nux/tutorials/getVisibleNuxSteps/getVisibleNuxSteps";
import type { NuxProgress } from "$/models/NuxProgress/NuxProgress";
import type { NuxStepFacts } from "@/components/Nux/tutorials/NuxTutorial.types";

/**
 * Data Explorer Save-menu flags the NUX tour needs during `build_data_page`.
 */
export const NuxExplorerSaveMenu = {
  /**
   * Whether the Save menu must stay open so Joyride can spotlight the
   * "Save to data page" item.
   *
   * Joyride remounts on step index, which would close an uncontrolled
   * Mantine Menu. Hold only while that item is the current tooltip.
   */
  shouldHoldOpen(options: {
    activeMilestoneKey: NuxProgress.MilestoneKey | undefined;
    activeStepIndex: number;
    facts: NuxStepFacts;
  }): boolean {
    const milestone = FIRST_DATA_PAGE_MILESTONES.find((candidate) => {
      return candidate.key === options.activeMilestoneKey;
    });
    const visibleSteps = getVisibleNuxSteps({
      steps: milestone?.steps ?? [],
      facts: options.facts,
    });
    return (
      visibleSteps[options.activeStepIndex]?.anchor ===
      NuxAnchors.ids.explorerSaveToDataPageItem
    );
  },

  /**
   * Whether Save to data page must open in create mode.
   *
   * The tour's last tooltip is "Create data page & save". List mode would
   * hide that button, and saving onto an existing data page does not emit
   * `data_page.created`.
   */
  shouldForceCreateMode(options: {
    activeMilestoneKey: NuxProgress.MilestoneKey | undefined;
  }): boolean {
    return options.activeMilestoneKey === "build_data_page";
  },
};
