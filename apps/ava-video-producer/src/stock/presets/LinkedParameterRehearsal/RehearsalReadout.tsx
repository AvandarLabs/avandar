import { isDefined } from "@avandar/utils";
import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getSlotWithRoomForSpacing } from "../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getReadoutTextsFromValue,
  type RestingValues,
} from "./getReadoutTextsFromValue";
import { READOUTS } from "./rehearsalLayout.constants";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

/** A ruler's place in the input. */
export type LanePath = readonly ["source"] | readonly ["outputs", number];

/** A value of a ruler on some frame. */
export type LaneValue = { value: number; isMoving: boolean };

type Props = LaneValue & {
  y: number;
  lane: LanePath;
  color: string | undefined;
  resting: RestingValues;
  /** Every value the ruler shows on its way, to be measured with this one. */
  witnesses: readonly LaneValue[];
};

/** Under its ruler. The sign for rounded hangs left of the digits. */
const BASELINE = 20;
const ROUNDED = {
  x: READOUTS.x - 4,
  width: 40,
  fontSize: 14,
  maxLines: 1,
  anchor: "end",
} as const;

type GetReadoutSlotOptions = {
  now: LaneValue;
  resting: RestingValues;
  role: ResolvedTypeStyle;
  lane: LanePath;
  y: number;
};

/** The slot of the best text for a value that has room on its line. */
function _getReadoutSlot({
  now,
  resting,
  role,
  lane,
  y,
}: Readonly<GetReadoutSlotOptions>): WrappedTextSlot {
  const slots = getReadoutTextsFromValue({ ...now, resting }).map((text) => {
    return getWrappedSlotFromHint({
      item: "linked-parameter-rehearsal",
      tokenPath: "text.graphic.data",
      role,
      text,
      x: READOUTS.x,
      y: y + BASELINE,
      width: READOUTS.width,
      fontSize: 14,
      maxLines: 1,
      breakLongWords: true,
      normalizeWhitespace: true,
      hint: { slotId: [...lane, "value"].join("."), fieldPath: lane },
    });
  });
  const fitting = slots.find((slot) => {
    const measured = getTextFitInsideOwnBounds(slot);
    return (
      measured.ok && getPaintedWidthFromLayout(measured.value) <= READOUTS.width
    );
  });
  if (fitting || slots.length === 1) {
    return fitting ?? slots[0];
  }
  // Nothing shorter can be written, so only here the letters move closer.
  return getSlotWithRoomForSpacing({
    slot: slots[slots.length - 1],
    bottom: y + BASELINE,
  });
}

function _getDistinctSlots(
  slots: readonly WrappedTextSlot[],
): readonly WrappedTextSlot[] {
  return [
    ...new Map(
      slots.map((slot) => {
        return [slot.text, slot];
      }),
    ).values(),
  ];
}

/**
 * The current value beside its ruler, with a sign for rounded exactly when
 * the text is not the value itself.
 */
export function RehearsalReadout({
  y,
  lane,
  color,
  resting,
  witnesses,
  ...now
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const getSlot = (laneValue: LaneValue) => {
    return _getReadoutSlot({ now: laneValue, resting, role, lane, y });
  };
  const slot = getSlot(now);
  const fitted = measureSlotForPaint({ collector, slot });
  // They share the slot's name, so each one is measured as a slot of its own.
  const hasRoomForAll = _getDistinctSlots(witnesses.map(getSlot))
    .map((other) => {
      return measureSlotForPaint({ collector, slot: other });
    })
    .every(isDefined);
  if (!hasRoomForAll) {
    return undefined;
  }
  return (
    <>
      {Number(slot.text) === now.value ? undefined : (
        <LabelInRoom
          fit={{ slotId: [...lane, "rounded"].join("."), fieldPath: lane }}
          text="≈"
          {...ROUNDED}
          y={y + BASELINE}
          bottom={y + BASELINE}
          color={color}
        />
      )}
      <PaintedFitText fitted={fitted} color={color} />
    </>
  );
}
