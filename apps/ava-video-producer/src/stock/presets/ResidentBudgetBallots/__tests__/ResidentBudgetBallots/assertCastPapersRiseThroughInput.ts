import { propEq } from "@avandar/utils";
import { assertCastPapersRiseThroughBallot as _assertCastPapersRiseThroughBallot } from "./assertCastPapersRiseThroughBallot";
import type {
  DEFAULT_INPUT,
  fixtures,
} from "../../ResidentBudgetBallots.fixtures";

/**
 * Asserts cast papers rise through the open top before traveling toward
 * tally columns.
 */
export function assertCastPapersRiseThroughInput(
  input: Readonly<
    typeof DEFAULT_INPUT | NonNullable<typeof fixtures>[number]["input"]
  >,
): void {
  const lanes = [
    ...input.projects.map(({ id }) => {
      return id;
    }),
    null,
  ];
  // Papers come out in the order of their lanes, not of their residents.
  lanes
    .flatMap((projectId) => {
      return input.ballots.filter(propEq("projectId", projectId));
    })
    .forEach((ballot, rank) => {
      return _assertCastPapersRiseThroughBallot({ ballot, rank, input });
    });
}
