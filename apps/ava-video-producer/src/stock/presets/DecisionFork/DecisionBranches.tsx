import { propEq } from "@avandar/utils";
import { getSketchPathsFromShape } from "../../../videoTheme/getSketchPathsFromShape/getSketchPathsFromShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BaseRail } from "./BaseRail";
import { DecisionBranch } from "./DecisionBranch";
import { CANVAS_LEFT } from "./DecisionFork.constants";
import { DecisionHeading } from "./DecisionHeading";
import { DecisionMarker } from "./DecisionMarker/DecisionMarker";
import { OUTCOME_CARD } from "./DecisionOutcome/OutcomeCard";
import {
  GATE_Y,
  MARKER_CLEARANCE,
  getRailXFromBranch,
  makeRoutePointsFromRail,
  type DecisionRoutePoint,
} from "./decisionRouteHelpers/decisionRouteHelpers";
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

type CubicYs = readonly [number, number, number, number];

function _getCubicYAt({ t, ys }: Readonly<{ t: number; ys: CubicYs }>): number {
  const rest = 1 - t;
  return (
    rest ** 3 * ys[0] +
    3 * rest ** 2 * t * ys[1] +
    3 * rest * t ** 2 * ys[2] +
    t ** 3 * ys[3]
  );
}

/** The highest drawn y of one cubic segment, at its ends or its turn. */
function _getCubicTopFromYs(ys: CubicYs): number {
  const first = ys[1] - ys[0];
  const second = ys[2] - ys[1];
  const third = ys[3] - ys[2];
  const quadratic = first - 2 * second + third;
  const linear = 2 * (second - first);
  const roots =
    Math.abs(quadratic) < 1e-12
      ? Math.abs(linear) < 1e-12
        ? []
        : [-first / linear]
      : [-1, 1]
          .map((sign) => {
            const discriminant = linear ** 2 - 4 * quadratic * first;
            return discriminant < 0
              ? NaN
              : (-linear + sign * Math.sqrt(discriminant)) / (2 * quadratic);
          })
          .filter((t) => {
            return t > 0 && t < 1;
          });
  return Math.min(
    ys[0],
    ys[3],
    ...roots.map((t) => {
      return _getCubicYAt({ t, ys });
    }),
  );
}

/** The highest drawn y of one quadratic segment. */
function _getQuadraticTopFromYs(ys: readonly [number, number, number]): number {
  const denominator = ys[0] - 2 * ys[1] + ys[2];
  const t = Math.abs(denominator) < 1e-12 ? NaN : (ys[0] - ys[1]) / denominator;
  const turned =
    t > 0 && t < 1
      ? (1 - t) ** 2 * ys[0] + 2 * (1 - t) * t * ys[1] + t ** 2 * ys[2]
      : Infinity;
  return Math.min(ys[0], ys[2], turned);
}

/**
 * The highest y one sketched path actually draws. A Bezier control point
 * overshoots its curve, so reading controls would lift the card top, and
 * the port with it, far above the ink under a rough profile.
 */
function _getDrawnTopFromPathData(d: string): number {
  const tokens = d.match(/[MLCQZ]|-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gu) ?? [];
  let top = Infinity;
  let index = 0;
  let command = "";
  let currentY = 0;
  const nextY = (): number => {
    index += 1;
    const y = Number(tokens[index]);
    index += 1;
    return y;
  };
  /* oxlint-disable-next-line avandar/require-imperative-reason --
     Path tokenizer whose commands consume different coordinate counts */
  while (index < tokens.length) {
    if (/^[MLCQZ]$/u.test(tokens[index])) {
      command = tokens[index];
      index += 1;
      if (command === "Z") {
        continue;
      }
    }
    if (command === "M" || command === "L") {
      currentY = nextY();
      top = Math.min(top, currentY);
      command = "L";
    } else if (command === "C") {
      const ys: CubicYs = [currentY, nextY(), nextY(), nextY()];
      top = Math.min(top, _getCubicTopFromYs(ys));
      currentY = ys[3];
    } else if (command === "Q") {
      const ys = [currentY, nextY(), nextY()] as const;
      top = Math.min(top, _getQuadraticTopFromYs(ys));
      currentY = ys[2];
    } else {
      index += 1;
    }
  }
  return top;
}

/** The highest drawn y among sketched card paths. */
function _getDrawnTopFromSketchPaths(
  paths: ReadonlyArray<{ d: string }>,
): number {
  return Math.min(
    ...paths.map((path) => {
      return _getDrawnTopFromPathData(path.d);
    }),
  );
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
    const paintedTop = (() => {
      if (!tokens.sketch.box.roughness) {
        return OUTCOME_CARD.y - strokeWidth / 2;
      }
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
        return _getDrawnTopFromSketchPaths(
          getSketchPathsFromShape({
            shape,
            profile: tokens.sketch.box,
            paint: { stroke: tokens.color.line, strokeWidth, fill },
          }),
        );
      });
      return Math.min(...tops) - strokeWidth / 2;
    })();
    // Never above the gate line: a sketch wild enough to bow the card top
    // up to it docks the marker on the line, clear of the condition row,
    // instead of chasing the bow into it and leaving a rail stub.
    return Math.max(GATE_Y, paintedTop - style.markerRadius - MARKER_CLEARANCE);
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
  const selectedIndex = options.input.branches.findIndex(
    propEq("id", options.input.selectedBranchId),
  );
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
