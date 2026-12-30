import type { useSchoolCostSatchelPresentation } from "../useSchoolCostSatchelPresentation";

/** The satchel as it is on one frame. */
export type Presentation = ReturnType<typeof useSchoolCostSatchelPresentation>;

/** What every part of the total is drawn from. */
export type SatchelTotalProps = {
  presentation: Presentation;
};
