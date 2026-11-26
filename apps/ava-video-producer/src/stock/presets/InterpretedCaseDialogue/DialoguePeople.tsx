import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DialogueCheckedLabel } from "./DialogueCheckedLabel";
import { DialogueGestures } from "./DialogueGestures";
import type { Input } from "./InterpretedCaseDialogue.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };
/** Direct participant-worker orientation keeps interpretation to one side. */
export function DialoguePeople({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g>
      <SketchedShape
        shape={{ kind: "path", d: "M300 500 H660 M330 500 V540 M630 500 V540" }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.inactive}
        strokeWidth={scales.stroke(5)}
      />
      {input.showSightlines ? (
        <SketchedShape
          shape={{ kind: "line", x1: 220, y1: 467, x2: 740, y2: 467 }}
          profile={tokens.sketch.shape}
          data-sightline=""
          stroke={tokens.color.inactive}
          strokeDasharray={atomic.dash.spaced.join(" ")}
        />
      ) : undefined}
      <PersonGlyph x={210} y={485} posture="seated" color={accent} />
      <PersonGlyph x={750} y={485} posture="seated" color={accent} />
      <PersonGlyph
        x={480}
        y={510}
        posture="seated"
        color={tokens.color.accentAlt}
      />
      <DialogueGestures frame={frame} accent={accent} />{" "}
      <g>
        <DialogueCheckedLabel slotId="people.participant" />
        <DialogueCheckedLabel slotId="people.worker" />
        <DialogueCheckedLabel slotId="people.interpreter" />
      </g>
    </g>
  );
}
