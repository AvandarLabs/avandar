import { GenericText } from "../../../graphics-common/GenericText";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import {
  getCheckedReleaseRawLayout,
  translateReleaseRawSlot,
} from "../ReleaseRepairTextGeometry";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { getVisibleReleaseIssueRowsFromInput } from "../getVisibleReleaseIssueRowsFromInput";
import type { Input } from "../ReleaseRepairObligations.schema";
import type { ReactNode } from "react";

type ParentProps = {
  input: Input;
  frame: number;
  accent: string;
  artifactX: number;
};

type Props = {
  artifactX: Readonly<ParentProps>["artifactX"];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  y: ReturnType<typeof getVisibleReleaseIssueRowsFromInput>[number]["y"];
  ordinal: ReturnType<
    typeof getVisibleReleaseIssueRowsFromInput
  >[number]["ordinal"];
};

/** Renders the release artifact ordinal in checked generic or Classic SVG. */
export function ReleaseIssueOrdinal(options: Readonly<Props>): ReactNode {
  const slot = translateReleaseRawSlot(
    useStockRawTextSlot(`artifact.issues.${options.ordinal - 1}.ordinal`),
    options.artifactX + 5,
    options.y + 4,
  );
  const measured = getCheckedReleaseRawLayout(slot);
  if (measured.profile === "generic") {
    return (
      <GenericText
        x={slot.x}
        y={slot.y}
        anchor="middle"
        role={slot.role}
        style={measured.style}
        run={measured.layout.lines[0]?.run}
        slotId={slot.slotId}
      >
        {slot.text}
      </GenericText>
    );
  }
  return (
    <text
      x={options.artifactX + 5}
      y={options.y + 4}
      textAnchor="middle"
      fontFamily={options.tokens.text.graphic.data.fontFamily}
      fontWeight={options.tokens.text.graphic.data.fontWeight}
      fontSize={options.tokens.text.graphic.data.fontSize}
      fill={options.tokens.text.graphic.data.color}
    >
      {options.ordinal}
    </text>
  );
}
