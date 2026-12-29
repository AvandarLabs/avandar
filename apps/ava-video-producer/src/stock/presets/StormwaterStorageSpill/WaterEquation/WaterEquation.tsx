import { propLte } from "@avandar/utils";
import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { getRoomySizes } from "../../../primitives/RoomyLabel/roomyLabelHelpers";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { STORMWATER_CUES } from "../stormwaterCues.constants";
import { STORMWATER_PLACES } from "../stormwaterPlaces.constants";
import { KEY_RADIUS } from "../WaterDestinations/WaterDestinationKey";
import { EquationPartLabel, FIGURE_HEIGHT } from "./EquationPartLabel";
import { getEquationLines } from "./getEquationLines";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../StormwaterStorageSpill.schema";
import type { WaterBalance } from "../WaterBalance/getWaterBalance";
import type { WaterColors } from "../WaterBalance/useWaterColors";
import type { EquationTerm, PlacedEquationPart } from "./getEquationLines";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  balance: WaterBalance;
  /** The size of the amounts in the rail, which these do not exceed. */
  amountSize: FitTextSize;
  colors: WaterColors;
  quietColor: string;
};

type PlacedEquation = {
  fontSize: FitTextSize;
  /** From one baseline to the next. */
  lineStep: number;
  /** The y of the first baseline. */
  firstY: number;
  parts: PlacedEquationPart[];
};

const { equation } = STORMWATER_PLACES;
/** The least distance of two baselines, so that keys do not touch. */
const LEAST_STEP = 2 * KEY_RADIUS + 1;

function _getTerms({
  input: { event, copy },
  balance: { amounts, order },
}: Readonly<Pick<Props, "input" | "balance">>): EquationTerm[] {
  const fieldPath = ["event", "incomingM3"];
  return [
    [{ id: "total", text: String(event.incomingM3), fieldPath }],
    ...order.map((destination, index) => {
      return [
        {
          id: `${destination}.sign`,
          text: index === 0 ? "=" : "+",
          fieldPath,
        },
        {
          id: destination,
          text: String(amounts[destination]),
          fieldPath,
          destination,
        },
      ];
    }),
    ...(copy.unit
      ? [[{ id: "unit", text: copy.unit, fieldPath: ["copy", "unit"] }]]
      : []),
  ];
}

/** The equation at the largest size that fits its room. */
function _getPlacedEquation({
  terms,
  role,
  amountSize,
}: Readonly<{
  terms: readonly EquationTerm[];
  role: ResolvedTypeStyle;
  amountSize: FitTextSize;
}>): PlacedEquation {
  const equations = getRoomySizes(amountSize).map((fontSize) => {
    const parts = getEquationLines({
      ...{ terms, role, fontSize },
      width: equation.width,
      keyRadius: KEY_RADIUS,
    });
    const lineStep = Math.max(LEAST_STEP, 1.3 * fontSize);
    const height =
      (parts.at(-1)?.line ?? 0) * lineStep +
      Math.max(FIGURE_HEIGHT * fontSize, 2 * KEY_RADIUS);
    return { fontSize, lineStep, parts, height };
  });
  const room = equation.bottom - equation.top;
  const { height, ...placed } =
    equations.find(propLte("height", room)) ?? equations[equations.length - 1];
  const middle = equation.top + (room - height) / 2;
  const firstRow = Math.max(FIGURE_HEIGHT * placed.fontSize, 2 * KEY_RADIUS);
  return {
    ...placed,
    firstY: middle + firstRow / 2 + (FIGURE_HEIGHT * placed.fontSize) / 2,
  };
}

/**
 * The storm as the sum of what became of it, in the order of the rail and
 * with the same keys. It shows once every amount in it is known.
 */
export function WaterEquation({
  frame,
  input,
  balance,
  amountSize,
  ...keyColors
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  if (!input.showBalance) {
    return null;
  }
  const terms = _getTerms({ input, balance });
  const { fontSize, lineStep, firstY, parts } = _getPlacedEquation({
    role,
    amountSize,
    terms,
  });
  return (
    <CueFadeIn
      frame={frame}
      cue={STORMWATER_CUES.equation}
      last={STORMWATER_CUES.settled}
      step="reveal"
      data-balance
    >
      {parts.map((part) => {
        return (
          <EquationPartLabel
            key={part.id}
            {...{ part, fontSize, ...keyColors }}
            y={firstY + part.line * lineStep}
          />
        );
      })}
    </CueFadeIn>
  );
}
