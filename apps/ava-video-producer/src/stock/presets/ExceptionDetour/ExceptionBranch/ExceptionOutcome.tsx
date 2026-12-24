import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { getLetterReachFromLayout } from "../../../primitives/LabelInRoom/getLetterReachFromLayout";
import { getRoomyLabelSlot } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";
import { getSlotWithRoomForSpacing } from "../../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { getTypeStyleWithRoom } from "../../../primitives/LabelInRoom/getTypeStyleWithRoom";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { getTextFitInsideOwnBounds } from "../../../textFit/getTextFitInsideOwnBounds";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { LabelRoom } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";
import type { DetourLayout } from "../useDetourLayout";
import type { ReactNode } from "react";

type Props = { text: string; card: DetourLayout["card"] };

/** Between the outcome's letters and the card's edges. */
const INSET = 4;

/** The outcome's first baseline, with its lines in the middle of the card. */
function _getBaseline({
  room,
  role,
}: Readonly<{ room: LabelRoom; role: ResolvedTypeStyle }>): number {
  const { bottom } = room;
  const { container: _container, ...fit } = room.fit;
  const slot = getSlotWithRoomForSpacing({
    bottom,
    slot: getRoomyLabelSlot({
      ...room,
      fit,
      role,
      item: "exception-detour",
    }),
  });
  const measured = getTextFitInsideOwnBounds({
    ...slot,
    role: getTypeStyleWithRoom({ slot, bottom }),
  });
  if (!measured.ok) {
    return room.y;
  }
  const { above, below } = getLetterReachFromLayout(measured.value);
  const height = above + getLastBaselineRise(measured.value) + below;
  const top = room.y - room.fontSize;
  return top + Math.max(0, bottom - top - height) / 2 + above;
}

/**
 * The outcome in the middle of its card. A font with measured letters that
 * does not fit is refused. Around Arial the lines move closer instead.
 */
export function ExceptionOutcome({ text, card }: Readonly<Props>): ReactNode {
  const {
    color,
    corner,
    sketch,
    text: type,
  } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const role = type.graphic.data;
  const room: LabelRoom = {
    text,
    x: card.x + card.width / 2,
    y: card.y + INSET + 18,
    bottom: card.y + card.height - INSET,
    width: 194,
    fontSize: 18,
    maxLines: 4,
    anchor: "middle",
    fit: {
      slotId: "exception.outcome",
      fieldPath: ["exception", "outcome"],
      container: {
        left: card.x,
        top: card.y,
        width: card.width,
        height: card.height,
        radius: scales.corner(corner.card),
        stroke: 0.5,
      },
      unsupportedGeometry: sketch.box.roughness ? "rough-box" : undefined,
    },
  };
  return (
    <g data-exception-outcome="true">
      <LabelInRoom
        {...room}
        y={_getBaseline({ room, role })}
        bottom={role.fontId === "arial" ? room.bottom : Number.MAX_VALUE}
        color={color.text}
      />
    </g>
  );
}
