import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { KeyText } from "../KeyText/KeyText";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { CoordinationLook } from "../coordinationLook/useCoordinationLook";
import type { ReactNode } from "react";

type Props = {
  /** The team's position in the authored list, which is its number. */
  index: number;
  box: Readonly<{ x: number; y: number; width: number; height: number }>;
  markerStyle: Input["markerStyle"];
  color: string;
  look: CoordinationLook;
};

/** The largest number that stays inside the small marker of a row. */
const NUMBER_CAP = 12.5;

/** The small marker with a team's number at the start of its row. */
export function RowMarker({
  index,
  box,
  markerStyle,
  color,
  look,
}: Readonly<Props>): ReactNode {
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const radius = markerStyle === "flags" ? 0 : scales.corner(corner.chip);
  return (
    <>
      <SteadyRect
        {...box}
        rx={radius}
        fill={look.surface}
        stroke={color}
        strokeWidth={look.lines.thin}
      />
      <KeyText
        part="data-team-legend-key"
        middle={{ x: box.x + box.width / 2, y: box.y + box.height / 2 }}
        cap={NUMBER_CAP}
        color={look.ink}
        frame={{ ...box, radius, line: look.lines.thin }}
        slotId={`teams.${index}.legendKey`}
        fieldPath={["teams", index]}
      >
        {String(index + 1)}
      </KeyText>
    </>
  );
}
