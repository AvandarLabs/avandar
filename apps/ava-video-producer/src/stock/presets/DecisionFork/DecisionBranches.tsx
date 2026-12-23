import { getSketchPathsFromShape } from "../../../videoTheme/getSketchPathsFromShape/getSketchPathsFromShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BaseRail } from "./BaseRail";
import { DecisionBranch } from "./DecisionBranch";
import { CANVAS_LEFT } from "./DecisionFork.constants";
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
import { SelectedTrace } from "./SelectedTrace";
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
};

/** The highest painted y among sketched card paths, controls included. */
function _getHighestSketchY(paths: ReadonlyArray<{ d: string }>): number {
  const ys = paths.flatMap((path) => {
    const numbers = [...path.d.matchAll(/-?\d+(?:\.\d+)?/gu)].map((match) => {
      return Number(match[0]);
    });
    return numbers.filter((_, index) => {
      return index % 2 === 1;
    });
  });
  return Math.min(...ys);
}

/**
 * A reader of the port above one column's outcome card, measured from the
 * card as painted: a rough box's sketched top, stroke included, less the
 * marker's radius and clearance, so rough themes keep the same gap.
 */
function usePortYReader(): (columnX: number) => number {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "DecisionFork",
    props: {},
  });
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = scales.stroke(style.outcomeStrokeWidth);
  return (columnX: number) => {
    let paintedTop = OUTCOME_CARD.y - strokeWidth / 2;
    if (tokens.sketch.box.roughness) {
      const shape = {
        kind: "rect",
        x: columnX - OUTCOME_CARD.width / 2,
        y: OUTCOME_CARD.y,
        width: OUTCOME_CARD.width,
        height: OUTCOME_CARD.height,
      } as const;
      // The card paints twice, filled and as an unfilled accent overlay,
      // and each sketch wobbles differently; the port clears the higher.
      const tops = [tokens.color.surface, "none"].map((fill) => {
        return _getHighestSketchY(
          getSketchPathsFromShape({
            shape,
            profile: tokens.sketch.box,
            paint: { stroke: tokens.color.line, strokeWidth, fill },
          }),
        );
      });
      paintedTop = Math.min(...tops) - strokeWidth / 2;
    }
    return paintedTop - style.markerRadius - MARKER_CLEARANCE;
  };
}

function _getBranchRoutes({
  input,
  branchSpacing,
  getPortY,
}: Readonly<{
  input: DecisionForkInput;
  branchSpacing: number;
  getPortY: (columnX: number) => number;
}>): Array<{
  columnX: number;
  railX: number;
  points: DecisionRoutePoint[];
}> {
  return input.branches.map((_, index) => {
    const columnX = CANVAS_LEFT + branchSpacing * (index + 0.5);
    const railX = getRailXFromBranch({
      index,
      branchCount: input.branches.length,
      branchSpacing,
    });
    return {
      columnX,
      railX,
      points: makeRoutePointsFromRail({
        columnX,
        railX,
        portY: getPortY(columnX),
      }),
    };
  });
}

type BranchRoutes = ReturnType<typeof _getBranchRoutes>;

function _renderRails({
  options,
  routes,
  selectedIndex,
}: Readonly<{
  options: Readonly<Props>;
  routes: BranchRoutes;
  selectedIndex: number;
}>): ReactNode {
  return options.input.branches.map((branch, index) => {
    return (
      <BaseRail
        key={branch.id}
        branchId={branch.id}
        routePoints={routes[index].points}
        frame={options.frame}
        isSelected={index === selectedIndex}
      />
    );
  });
}

function _renderBranchBodies({
  options,
  routes,
  selectedIndex,
}: Readonly<{
  options: Readonly<Props>;
  routes: BranchRoutes;
  selectedIndex: number;
}>): ReactNode {
  return options.input.branches.map((branch, index) => {
    return (
      <DecisionBranch
        key={branch.id}
        branch={branch}
        x={routes[index].columnX}
        railX={routes[index].railX}
        frame={options.frame}
        index={index}
        accent={options.accent}
        isSelected={index === selectedIndex}
        showUnchosenOutcomes={options.input.showUnchosenOutcomes}
      />
    );
  });
}

/**
 * The branches in paint order: every base rail first, then the chosen
 * accent trace whole, then the cards and gates, so no later branch's grey
 * rail can paint over the one full-strength route.
 */
export function DecisionBranches(options: Readonly<Props>): ReactNode {
  const routes = _getBranchRoutes({
    input: options.input,
    branchSpacing: options.branchSpacing,
    getPortY: usePortYReader(),
  });
  const selectedIndex = options.input.branches.findIndex((branch) => {
    return branch.id === options.input.selectedBranchId;
  });
  const selectedRoute = routes[selectedIndex];
  const layers = { options, routes, selectedIndex };
  return (
    <>
      <DecisionHeading frame={options.frame} input={options.input} />
      <DecisionTrunk frame={options.frame} accent={options.accent} />
      {_renderRails(layers)}
      {selectedRoute ? (
        <SelectedTrace
          routePoints={selectedRoute.points}
          frame={options.frame}
          accent={options.accent}
        />
      ) : null}
      {_renderBranchBodies(layers)}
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
