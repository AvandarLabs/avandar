import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DecisionBranch } from "./DecisionBranch";
import { DecisionHeading } from "./DecisionHeading";
import { DecisionMarker } from "./DecisionMarker/DecisionMarker";
import { OUTCOME_CARD } from "./DecisionOutcome/OutcomeCard";
import {
  MARKER_CLEARANCE,
  getRailXFromBranch,
  makeRoutePointsFromRail,
  type DecisionRoutePoint,
} from "./DecisionRoute/DecisionRoute";
import { DecisionTrunk } from "./DecisionTrunk";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { DecisionForkInput } from "./DecisionFork.schema";
import type { ReactNode } from "react";

/** Frame-controlled authored choice preserves the established input type. */
export type ParentProps = GraphicProps & {
  input: DecisionForkInput;
};

type Props = {
  frame: ParentProps["frame"];
  accent: ParentProps["accent"];
  input: ParentProps["input"];
  branchSpacing: number;
  selectedX: number;
};

/** The exterior port above a painted outcome card, by marker clearance. */
function usePortY(): number {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "DecisionFork",
    props: {},
  });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    OUTCOME_CARD.y -
    scales.stroke(style.outcomeStrokeWidth) / 2 -
    style.markerRadius -
    MARKER_CLEARANCE
  );
}

function _getBranchRoutes({
  input,
  branchSpacing,
  portY,
}: Readonly<{
  input: DecisionForkInput;
  branchSpacing: number;
  portY: number;
}>): Array<{
  columnX: number;
  railX: number;
  points: DecisionRoutePoint[];
}> {
  return input.branches.map((_, index) => {
    const columnX = 40 + branchSpacing * (index + 0.5);
    const railX = getRailXFromBranch({
      index,
      branchCount: input.branches.length,
      branchSpacing,
    });
    return {
      columnX,
      railX,
      points: makeRoutePointsFromRail({ columnX, railX, portY }),
    };
  });
}

/** Renders the decision branches in authored paint order. */
export function DecisionBranches(options: Readonly<Props>): ReactNode {
  const portY = usePortY();
  const routes = _getBranchRoutes({
    input: options.input,
    branchSpacing: options.branchSpacing,
    portY,
  });
  const selectedRoute =
    routes[
      options.input.branches.findIndex((branch) => {
        return branch.id === options.input.selectedBranchId;
      })
    ];
  return (
    <>
      <DecisionHeading frame={options.frame} input={options.input} />
      <DecisionTrunk frame={options.frame} accent={options.accent} />
      {options.input.branches.map((branch, index) => {
        return (
          <DecisionBranch
            key={branch.id}
            branch={branch}
            x={routes[index].columnX}
            railX={routes[index].railX}
            routePoints={routes[index].points}
            frame={options.frame}
            index={index}
            accent={options.accent}
            isSelected={branch.id === options.input.selectedBranchId}
            showUnchosenOutcomes={options.input.showUnchosenOutcomes}
          />
        );
      })}
      {selectedRoute ? (
        <DecisionMarker
          frame={options.frame}
          routePoints={selectedRoute.points}
          accent={options.accent}
          branchId={options.input.selectedBranchId}
        />
      ) : null}
    </>
  );
}
