import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getNoteRoom, NOTE, NOTE_X } from "./ledgerNotes.constants";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { ReactNode } from "react";

type Props = {
  note: keyof typeof NOTE_X;
  text: string;
  y: number;
  stroke: string;
  fontSize: FitTextSize;
};

/** One of the two notes: a word in an outline of its own. */
export function LedgerNote({
  note,
  text,
  y,
  stroke,
  fontSize,
}: Readonly<Props>): ReactNode {
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const { width, height } = NOTE;
  const x = NOTE_X[note];
  return (
    <g data-note={note}>
      <SteadyRect
        {...{ x, y, width, height, stroke, strokeWidth }}
        rx={Math.min(height / 2, scales.corner(corner.pill))}
        fill="none"
      />
      <LabelInRoom
        {...{ ...getNoteRoom(y), text, fontSize }}
        x={x + width / 2}
        anchor="middle"
        fit={{ slotId: note, fieldPath: [note] }}
      />
    </g>
  );
}
