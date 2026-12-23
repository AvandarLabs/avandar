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
function _createLabelFits({
  index,
  field,
  bounds,
  kind,
}: Readonly<{
  index: number;
  field: "label" | "kind" | "workLabel";
  bounds: { x: number; y: number; width: number; height: number };
  kind?: Input["slots"][number]["kind"];
}>): TextFitHint[] {
  const fieldPath =
    kind === undefined ? ["slots", index, field] : ["labels", kind];
  return [{ slotId: `slots.${index}.${field}`, fieldPath, bounds }];
}

function _createSlotGeometry(options: Readonly<Props>) {
  const { index, input, slot } = options;
  const { kind } = slot;
  const width = 860 / input.slots.length;
  const x = 50 + index * width;
  const bounds = { x: x + 0.5, y: 210.5, width: width - 1, height: 299 };
  return {
    x,
    width,
    fits: {
      label: _createLabelFits({ index, field: "label", bounds }),
      kind: _createLabelFits({ index, field: "kind", bounds, kind }),
      workLabel: _createLabelFits({ index, field: "workLabel", bounds }),
    },
  };
}

/** Equal unchanged schedule blocks retain kinds, names and work commitments. */
export function ProtectedSlot(props: Readonly<Props>): ReactNode {
  const { slot, frame, input, accent, id } = props;
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { x, width, fits } = _createSlotGeometry(props);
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
            fits={fits.label}
            labels={[[slot.label, x + 8, 230, width - 16, 12, 5]]}
          />
        </g>
      ) : undefined}
      <LabelSlots
        fits={fits.kind}
        labels={[[input.labels[slot.kind], x + 8, 310, width - 16, 12, 6]]}
      />
      {slot.workLabel !== null ? (
        <LabelSlots
          fits={fits.workLabel}
          labels={[[slot.workLabel, x + 8, 425, width - 16, 12, 5]]}
        />
      ) : undefined}
    </g>
  );
}
