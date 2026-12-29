import { type Input } from "../ReleaseRepairObligations.schema";
import type { fixtures } from "../ReleaseRepairObligations.fixtures";
import type { render } from "./ReleaseRepairObligationsTestHelpers";

/** Inputs consumed by the corresponding rendered assertions. */

/** Inputs accepted by assert one open blocker holds held. */
export type AssertOneOpenBlockerHoldsHeldOptions = {
  held: string;
  setup: string;
  deliveredMarkup: ReturnType<typeof render>;
  delivered: string;
  heldInput: NonNullable<typeof fixtures>[number]["input"];
};

/** Inputs consumed by the corresponding rendered assertions. */

/** Inputs accepted by assert unfolding connectors contact visible path. */
export type AssertUnfoldingConnectorsContactVisiblePathOptions = {
  path: RegExpExecArray[][number][0];
  id: RegExpExecArray[][number][1];
  markup: ReturnType<typeof render>;
  issueMarks: string;
};

/** Inputs consumed by the corresponding rendered assertions. */

/** Inputs accepted by assert unfolding connectors contact visible frame. */
export type AssertUnfoldingConnectorsContactVisibleFrameOptions = {
  frame: number;
  input: Readonly<Input>;
  issueMarks: string;
  showResolvedIssues: boolean;
};
