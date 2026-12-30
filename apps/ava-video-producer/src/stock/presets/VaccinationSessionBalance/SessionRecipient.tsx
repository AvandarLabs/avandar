import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SceneLabel } from "./SceneLabel";
import { SESSION_GEOMETRY } from "./sessionGeometry.constants";
import { SessionWall } from "./SessionWall";
import type { SessionRecipientSlot } from "./getSessionLayoutFromInput/getSessionLayoutFromInput";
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
  give,
}: Readonly<{
  pocket: SessionRecipientSlot["pocket"];
  strokeWidth: number;
  /** Extra room under the units for a hand-drawn floor. */
  give: number;
}>): string {
  const { unitInset, widthPerUnit } = SESSION_GEOMETRY.pocket;
  const smoothFloorY =
    usedPanel.terminalY + unit.height / 2 + wallClearance + strokeWidth / 2;
  const floorY = smoothFloorY + give;
  const firstUnitX = pocket.x + unitInset;
  const lastUnitX = firstUnitX + widthPerUnit * (pocket.numUnits - 1);
  const top = smoothFloorY - POCKET_WALL_HEIGHT;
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
    strokeWidth: scales.stroke(tokens.stroke.hairline),
  };
  return (
    <>
      <SessionWall
        {...stroke}
        getPath={(give) => {
          return _getPocketPath({ pocket, give, ...stroke });
        }}
        stroke={tokens.color.textMuted}
      />
      <PersonGlyph
        x={pocket.centerX}
        y={PERSON.y}
        size={PERSON.size}
        color={tokens.color.text}
      />
      <SessionWall
        {...stroke}
        getPath={() => {
          return _getLeaderPath({ pocket, labelSlot });
        }}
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
