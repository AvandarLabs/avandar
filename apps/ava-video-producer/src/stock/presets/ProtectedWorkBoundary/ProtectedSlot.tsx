import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ProtectedSlotBody } from "./ProtectedSlotBody";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { Input } from "./ProtectedWorkBoundary.schema";
import type { ReactNode } from "react";

type Props = {
  slot: Input["slots"][number];
  index: number;
  frame: number;
  input: Input;
  accent: string;
  id: string;
};
function _createLabelFits(
  index: number,
  field: "label" | "kind" | "workLabel",
  bounds: { x: number; y: number; width: number; height: number },
  kind?: Input["slots"][number]["kind"],
): TextFitHint[] {
  const fieldPath =
    kind === undefined ? ["slots", index, field] : ["labels", kind];
  return [{ slotId: `slots.${index}.${field}`, fieldPath, bounds }];
}

/** Equal unchanged schedule blocks retain kinds, names and work commitments. */
export function ProtectedSlot(props: Readonly<Props>): ReactNode {
  const { slot, index, frame, input, accent, id } = props;
  const motion = GraphicThemeHooks.useGraphicMotion();
  const width = 860 / input.slots.length,
    x = 50 + index * width;
  const bounds = { x: x + 0.5, y: 210.5, width: width - 1, height: 299 };
  return (
    <g
      data-slot={slot.id}
      data-kind={slot.kind}
      data-commitment={slot.workLabel ?? ""}
      opacity={motion.ramp(frame, 12, motion.scale(26))}
    >
      <ProtectedSlotBody
        slot={slot}
        x={x}
        width={width}
        accent={accent}
        id={id}
      />
      {input.showSlotLabels ? (
        <g data-slot-label={slot.id}>
          <LabelSlots
            fits={_createLabelFits(index, "label", bounds)}
            labels={[[slot.label, x + 8, 230, width - 16, 12, 5]]}
          />
        </g>
      ) : undefined}
      <LabelSlots
        fits={_createLabelFits(index, "kind", bounds, slot.kind)}
        labels={[[input.labels[slot.kind], x + 8, 310, width - 16, 12, 6]]}
      />
      {slot.workLabel !== null ? (
        <LabelSlots
          fits={_createLabelFits(index, "workLabel", bounds)}
          labels={[[slot.workLabel, x + 8, 425, width - 16, 12, 5]]}
        />
      ) : undefined}
    </g>
  );
}
