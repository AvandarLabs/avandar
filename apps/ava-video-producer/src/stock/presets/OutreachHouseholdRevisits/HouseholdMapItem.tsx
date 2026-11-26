import { prop, propEq } from "@avandar/utils";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HouseholdMapLabels } from "./HouseholdMapLabels";
import type { Input } from "./OutreachHouseholdRevisits.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  household: Input["households"][number];
  index: number;
  completed: Input["visits"];
  accent: string;
};

type HouseholdPlacement = {
  x: number;
  y: number;
  rowY: number;
  events: Input["visits"];
  state: "contacted" | "no-contact" | "unvisited";
  color: string;
  leaderPath: string;
  outline: string;
  strokeWidth: number;
};

function _getPlacement(
  props: Readonly<Props>,
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>,
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>,
): HouseholdPlacement {
  const { household, index, completed, accent } = props;
  const x = 80 + household.x * 480;
  const y = 120 + household.y * 270;
  const rowY = 112 + index * 38;
  const events = completed.filter(propEq("householdId", household.id));
  const state = events.some(prop("contacted"))
    ? "contacted"
    : events.length
      ? "no-contact"
      : "unvisited";
  const color =
    state === "contacted"
      ? accent
      : state === "no-contact"
        ? tokens.color.highlight
        : tokens.color.inactive;
  const leaderPath = `M${x + 19} ${y} L600 ${rowY} H620`;
  const outline = `M${x - 18} ${y - 3} L${x} ${y - 20} L${x + 18} ${y - 3} V${y + 20} H${x - 18} Z`;
  const strokeWidth = scales.stroke(
    state === "contacted" ? tokens.stroke.emphasis : tokens.stroke.outline,
  );
  return { x, y, rowY, events, state, color, leaderPath, outline, strokeWidth };
}

/**
 * Renders one keyed household outline, leader, checked labels, and visit stamps
 * for `HouseholdMap`.
 */
export function HouseholdMapItem(props: Readonly<Props>): ReactNode {
  const { input, household, index, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const placement = _getPlacement(props, tokens, scales);
  return (
    <g
      data-household-id={household.id}
      data-x={placement.x}
      data-y={placement.y}
      data-events={placement.events.length}
      data-state={placement.state}
    >
      <SketchedShape
        shape={{ kind: "path", d: placement.leaderPath }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.line}
        fill="none"
      />
      <g data-home-outline={household.id}>
        <SketchedShape
          shape={{ kind: "path", d: placement.outline }}
          profile={tokens.sketch.shape}
          fill={tokens.color.surface}
          stroke={placement.color}
          strokeWidth={placement.strokeWidth}
        />
      </g>
      <HouseholdMapLabels
        showVisitStamps={input.showVisitStamps}
        household={household}
        index={index}
        accent={accent}
        placement={placement}
      />
    </g>
  );
}
