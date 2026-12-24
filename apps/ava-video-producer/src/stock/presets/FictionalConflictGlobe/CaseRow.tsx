import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import { useLabelInRoom } from "../../primitives/LabelInRoom/useLabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CaseNumber } from "./CaseNumber";
import { CASE_ROOMS } from "./caseRooms.constants";
import { OffViewSign } from "./OffViewSign";
import { useQuietColor } from "./useQuietColor";
import type { Input } from "./FictionalConflictGlobe.schema";
import type { ThemedType } from "./useThemedType";
import type { ReactNode } from "react";

type Props = {
  incident: Input["incidents"][number];
  index: number;
  isFront: boolean;
  color: string;
  /** How strongly the case is accented, from 0 to 1. */
  accent: number;
  /** The sizes that every row has room for. */
  labelType: ThemedType;
  signType: ThemedType;
};

const ROWS = { top: 145, pitch: 100, numberX: 625, labelX: 650 };

/**
 * The row of one case, which stays in its place. While the case is on the
 * other side of the globe the row is quiet and says so.
 */
export function CaseRow({
  incident,
  index,
  isFront,
  color,
  accent,
  labelType,
  signType,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const quietColor = useQuietColor();
  const y = ROWS.top + index * ROWS.pitch;
  const label = useLabelInRoom({
    text: incident.label,
    fit: {
      slotId: `incidents.${index}.label`,
      fieldPath: ["incidents", index, "label"],
    },
    ...CASE_ROOMS.name,
    x: ROWS.labelX,
    y: y + labelType.drop,
    bottom: y + CASE_ROOMS.name.bottom,
    fontSize: labelType.fontSize,
  });
  // A case without a name still says where it is.
  const hasName = incident.label.trim() !== "";
  const signY =
    label && hasName ? y + labelType.drop + getLastBaselineRise(label) + 18 : y;
  return (
    <g data-incident-label={incident.id} data-view={isFront ? "front" : "off"}>
      <CaseNumber
        {...{ index, accent, id: incident.id }}
        slot="ordinal"
        x={ROWS.numberX}
        y={y - 5}
        color={isFront ? color : quietColor}
        strokeColor={isFront ? color : tokens.color.inactive}
      />
      <PaintedFitText fitted={label} color={isFront ? undefined : quietColor} />
      {isFront ? undefined : (
        <OffViewSign {...{ index, type: signType }} x={ROWS.labelX} y={signY} />
      )}
    </g>
  );
}
