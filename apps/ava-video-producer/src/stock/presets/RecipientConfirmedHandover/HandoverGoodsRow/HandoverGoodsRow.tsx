import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HANDOVER_LABEL_SIZE } from "../handoverLabels.constants";
import { OfferedUnits } from "./OfferedUnits";
import { QuantityLine } from "./QuantityLine";
import type { getHandoverSchedule } from "../handoverScheduleHelpers";
import type { Input } from "../RecipientConfirmedHandover.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  frame: number;
  accent: string;
  selections: ReturnType<typeof getHandoverSchedule>;
  received: number;
};

/** One offered-good row preserves its full units and optional quantity list. */
export function HandoverGoodsRow(props: Readonly<Props>): ReactNode {
  const { input, index, frame, accent, selections, received } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const content = input.contents[index];
  return (
    <g>
      <LabelInRoom
        fit={{
          slotId: `contents.${index}.label`,
          fieldPath: ["contents", index, "label"],
        }}
        text={content.label}
        x={40}
        y={164 + index * 78}
        bottom={221 + index * 78}
        width={112}
        fontSize={HANDOVER_LABEL_SIZE}
        maxLines={6}
      />
      <SteadyShape
        shape={{ kind: "path", d: `M192 ${207 + index * 78} H336` }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.line}
        strokeWidth={Math.min(6, scales.stroke(tokens.stroke.emphasis))}
      />
      {input.showQuantityList ? (
        <QuantityLine count={content.offeredUnits - received} index={index} />
      ) : undefined}
      <OfferedUnits {...{ input, index, frame, accent, selections }} />
    </g>
  );
}
