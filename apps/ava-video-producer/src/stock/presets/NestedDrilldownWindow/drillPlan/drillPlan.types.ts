import type { Input } from "../NestedDrilldownWindow.schema";

/** A place on the stage. */
export type PlanBox = { x: number; y: number; width: number; height: number };

/** One record and where its card stands after each narrowing. */
export type PlanCard = {
  record: Input["records"][number];
  /** Its place in the input, which names its fields. */
  index: number;
  overview: PlanBox;
  /** Its place in the first window, if its group is chosen. */
  opened: PlanBox | undefined;
  /** Its place in the second window, if its subgroup is chosen too. */
  chosen: PlanBox | undefined;
};

/** A group or a subgroup and the column it has at first. */
export type PlanColumn = { name: string; isChosen: boolean; box: PlanBox };

/** Every place of an input, before any frame or theme is known. */
export type DrillPlan = {
  groups: PlanColumn[];
  /** The subgroups of the chosen group. None for a path of one level. */
  subgroups: PlanColumn[];
  cards: PlanCard[];
  /** The first window when it is open. */
  window: PlanBox;
  /** The second window when it is open. */
  innerWindow: PlanBox;
  /** The height of a card that only tells its name. */
  cardHeight: number;
  /** The narrowest a card gets. */
  leastCardWidth: number;
};
