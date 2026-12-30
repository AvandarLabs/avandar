import type { fixtures } from "../StormwaterStorageSpill.fixtures";
import type { REVIEW_FIXTURES } from "../StormwaterStorageSpill.reviewFixtures";
import type { _render } from "./StormwaterStorageSpillTestHelpers";

/** Inputs consumed by the corresponding rendered assertions. */

/** Inputs accepted by assert physical water destination its caption. */
export type AssertPhysicalWaterDestinationItsCaptionOptions = {
  frame: number;
  caption: RegExpMatchArray[number];
  color: RegExpMatchArray[number];
  physical: RegExpMatchArray[number];
  index: number;
  destination: string;
  markup: ReturnType<typeof _render>;
  supplied: Omit<
    (typeof fixtures)[number]["input"],
    "overflowSide" | "showBalance"
  > & { overflowSide: "left" | "right"; showBalance: boolean };
};

/** Inputs consumed by the corresponding rendered assertions. */

/** Inputs accepted by assert physical water destination its pool owned. */
export type AssertPhysicalWaterDestinationItsPoolOwnedOptions = {
  frame: number;
  pool: string | string | RegExpMatchArray[number];
  color: RegExpMatchArray[number];
  destination: string;
  physical: RegExpMatchArray[number];
  markup: ReturnType<typeof _render>;
  supplied: Omit<
    (typeof fixtures)[number]["input"],
    "overflowSide" | "showBalance"
  > & { overflowSide: "left" | "right"; showBalance: boolean };
};

/** Inputs consumed by the corresponding rendered assertions. */

/** Inputs accepted by assert physical water destination its pool pool. */
export type AssertPhysicalWaterDestinationItsPoolPoolOptions = {
  pool: string | string | RegExpMatchArray[number];
  color: RegExpMatchArray[number];
  destination: string;
  physical: RegExpMatchArray[number];
  overflowSide: "left" | "right";
};

/** Inputs consumed by the corresponding rendered assertions. */

/** Inputs accepted by assert physical water destination its pool. */
export type AssertPhysicalWaterDestinationItsPoolOptions = {
  pool: string | string | RegExpMatchArray[number];
  color: RegExpMatchArray[number];
  destination: string;
  physical: RegExpMatchArray[number];
  overflowSide: "left" | "right";
};

/** Inputs consumed by the corresponding rendered assertions. */

/** Inputs accepted by assert water fractions conserve inflow spill crest. */
export type AssertWaterFractionsConserveInflowSpillCrestOptions = {
  spill: string;
  overflow: number;
  incoming: (typeof fixtures)[number]["input"]["event"]["incomingM3"];
  markup: ReturnType<typeof _render>;
  input: (typeof fixtures)[number]["input"];
  detained: number;
};

/** Inputs consumed by the corresponding rendered assertions. */

/** Inputs accepted by assert water fractions conserve inflow spill. */
export type AssertWaterFractionsConserveInflowSpillOptions = {
  spill: string;
  overflow: number;
  incoming: (typeof fixtures)[number]["input"]["event"]["incomingM3"];
  markup: ReturnType<typeof _render>;
  input: (typeof fixtures)[number]["input"];
  detained: number;
};

/** Inputs consumed by the corresponding rendered assertions. */

/** Inputs accepted by assert physical water destination its show balance. */
export type AssertPhysicalWaterDestinationItsShowBalanceOptions = {
  showBalance: boolean;
  input: (typeof fixtures)[number]["input"];
  overflowSide: "left" | "right";
  id: ((typeof REVIEW_FIXTURES)[number] | (typeof fixtures)[number])["id"];
};
