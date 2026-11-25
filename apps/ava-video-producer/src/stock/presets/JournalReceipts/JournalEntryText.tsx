import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { JournalCheckedLabel } from "./JournalCheckedLabel";
import { LABELS_CUE } from "./journalTiming";
import type { Input } from "./JournalReceipts.schema";
import type { ReactNode } from "react";

type Props = { entryIndex: number; input: Input; frame: number };

/** Entry labels and optional identities occupy separate fixed-size slots. */
export function JournalEntryText({
  entryIndex,
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const horizontal = input.foldDirection === "horizontal";
  if (!input.showLabels || frame < LABELS_CUE) {
    return (
      <SketchedShape
        shape={{
          kind: "path",
          d: horizontal ? "M12 36 h96 M12 48 h70" : "M12 25 h220 M12 36 h160",
        }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.inactive}
        strokeWidth={scales.stroke(tokens.stroke.default)}
      />
    );
  }
  return (
    <g>
      <JournalCheckedLabel
        slotId={`entries.${entryIndex}.label`}
        color={tokens.color.text}
      />
      {input.showIdentifiers ? (
        <JournalCheckedLabel
          slotId={`entries.${entryIndex}.id`}
          color={tokens.color.textMuted}
        />
      ) : undefined}
    </g>
  );
}
