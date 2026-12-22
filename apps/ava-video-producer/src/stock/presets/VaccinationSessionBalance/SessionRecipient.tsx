import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SceneLabel } from "./SceneLabel";
import { SESSION_GEOMETRY } from "./sessionGeometry.constants";
import type { SessionRecipientSlot } from "./getSessionLayoutFromInput";
import type { ReactNode } from "react";

type Props = { recipient: SessionRecipientSlot; index: number };

const { usedPanel, openingY, unit, wallClearance } = SESSION_GEOMETRY;
/** Distance from a pocket's outermost units to its drawn side walls. */
const POCKET_REACH = 11;
const POCKET_WALL_HEIGHT = 20;
const PERSON = { y: 318, size: 28 };
/** The leader leaves the person's feet and fans out to the label rows. */
const LEADER = { fromY: 336, fanY: 345, labelGap: 14 };

function _getRecipientFit(index: number) {
  return {
    slotId: `recipients.${index}.label`,
    fieldPath: ["recipients", index, "label"],
    container: {
      left: usedPanel.left,
      top: openingY,
      width: usedPanel.right - usedPanel.left,
      height: usedPanel.bottom - openingY,
      radius: 0,
      stroke: 0.5,
    },
  };
}

function _getPocketPath({
  pocket,
  strokeWidth,
}: Readonly<{
  pocket: SessionRecipientSlot["pocket"];
  strokeWidth: number;
}>): string {
  const { unitInset, widthPerUnit } = SESSION_GEOMETRY.pocket;
  const floorY =
    usedPanel.terminalY + unit.height / 2 + wallClearance + strokeWidth / 2;
  const firstUnitX = pocket.x + unitInset;
  const lastUnitX = firstUnitX + widthPerUnit * (pocket.k - 1);
  const top = floorY - POCKET_WALL_HEIGHT;
  return `M${firstUnitX - POCKET_REACH} ${top} V${floorY} H${lastUnitX + POCKET_REACH} V${top}`;
}

function _getLeaderPath({
  pocket,
  labelSlot,
}: Readonly<Pick<SessionRecipientSlot, "pocket" | "labelSlot">>): string {
  return [
    `M${pocket.centerX} ${LEADER.fromY}`,
    `L${labelSlot.x} ${LEADER.fanY}`,
    `V${labelSlot.y - LEADER.labelGap}`,
  ].join(" ");
}

/**
 * One recipient's pocket, with the person below their units and a leader
 * down to their name. `SessionRecipients` draws one for each person served.
 */
export function SessionRecipient({
  recipient,
  index,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { label, pocket, labelSlot } = recipient;
  const stroke = {
    profile: tokens.sketch.shape,
    fill: "none",
    strokeWidth: scales.stroke(tokens.stroke.hairline),
  };
  return (
    <>
      <SketchedShape
        {...stroke}
        shape={{ kind: "path", d: _getPocketPath({ pocket, ...stroke }) }}
        stroke={tokens.color.textMuted}
      />
      <PersonGlyph
        x={pocket.centerX}
        y={PERSON.y}
        size={PERSON.size}
        color={tokens.color.text}
      />
      <SketchedShape
        {...stroke}
        shape={{ kind: "path", d: _getLeaderPath({ pocket, labelSlot }) }}
        stroke={tokens.color.line}
      />
      <SceneLabel
        fit={_getRecipientFit(index)}
        text={label}
        x={labelSlot.x}
        y={labelSlot.y}
        width={labelSlot.width}
        lines={4}
        anchor="middle"
      />
    </>
  );
}
