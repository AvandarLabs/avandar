import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getColorFromMix } from "./getColorFromMix";
import { getUnitPoseFromRoute } from "./getUnitPoseFromRoute";
import { SESSION_GEOMETRY } from "./sessionGeometry.constants";
import { SessionTray } from "./SessionTray";
import { SessionWall } from "./SessionWall";
import type {
  SessionLayout,
  SessionRecipientSlot,
} from "./getSessionLayoutFromInput/getSessionLayoutFromInput";
import type { ReactNode } from "react";

type Props = { layout: SessionLayout; frame: number };

const { openingY, unit } = SESSION_GEOMETRY;
/** Free space beside the outermost units of an opening in the used panel. */
const OPENING_MARGIN = 4;
/** A larger corner would reach over the first pocket's opening. */
const MAX_PANEL_CORNER = 14;

/**
 * The used panel's outline: a closed rounded box whose lid is open only over
 * the ports of each recipient's pocket.
 */
function _getUsedPanelPath({
  recipients,
  corner,
  give,
}: Readonly<{
  recipients: readonly SessionRecipientSlot[];
  corner: number;
  /** Extra room beside each opening for a hand-drawn lid. */
  give: number;
}>): string {
  const { left, right, bottom } = SESSION_GEOMETRY.usedPanel;
  const { unitInset, widthPerUnit } = SESSION_GEOMETRY.pocket;
  const reach = unit.width / 2 + OPENING_MARGIN + give;
  const lid = recipients
    .map(({ pocket }) => {
      const firstPortX = pocket.x + unitInset;
      const lastPortX = firstPortX + widthPerUnit * (pocket.numUnits - 1);
      return `H${firstPortX - reach} M${lastPortX + reach} ${openingY}`;
    })
    .join(" ");
  return [
    `M${left} ${openingY + corner}`,
    `Q${left} ${openingY} ${left + corner} ${openingY}`,
    lid,
    `H${right - corner}`,
    `Q${right} ${openingY} ${right} ${openingY + corner}`,
    `V${bottom - corner}`,
    `Q${right} ${bottom} ${right - corner} ${bottom}`,
    `H${left + corner}`,
    `Q${left} ${bottom} ${left} ${bottom - corner}`,
    `V${openingY + corner}`,
  ].join(" ");
}

/** How far the deepest lost unit is inside the loss tray, from 0 to 1. */
function _getLossContact({
  layout,
  frame,
  easing,
}: Readonly<Props & { easing: (progress: number) => number }>): number {
  return Math.max(
    ...layout.units.map((route) => {
      return getUnitPoseFromRoute({ route, frame, easing }).lossContact;
    }),
  );
}

/**
 * The used panel and the remaining and loss trays, each open above exactly
 * the units it receives. The loss tray takes the loss color together with
 * the first unit that enters it. Drawn once by `VaccinationSessionBalance`.
 */
export function SessionFurniture({
  layout,
  frame,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { easing } = GraphicThemeHooks.useGraphicMotion().travel;
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const lossColor = getColorFromMix({
    t: _getLossContact({ layout, frame, easing }),
    from: tokens.color.line,
    to: tokens.color.highlight,
  });
  return (
    <g>
      <SessionWall
        getPath={(give) => {
          return _getUsedPanelPath({
            recipients: layout.recipients,
            corner: Math.min(scales.corner(12), MAX_PANEL_CORNER),
            give,
          });
        }}
        profile={tokens.sketch.box}
        stroke={tokens.color.line}
        strokeWidth={scales.stroke(tokens.stroke.hairline)}
      />
      <SessionTray
        tray={SESSION_GEOMETRY.remainingTray}
        top={openingY}
        color={tokens.color.line}
      />
      <SessionTray
        tray={SESSION_GEOMETRY.lossTray}
        top={SESSION_GEOMETRY.lossTray.openingY}
        color={lossColor}
      />
    </g>
  );
}
