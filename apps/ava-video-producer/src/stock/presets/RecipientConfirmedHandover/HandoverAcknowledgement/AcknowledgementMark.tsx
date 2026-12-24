import { FitText } from "../../../primitives/FitText/FitText";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { type Props as HandoverAcknowledgementSharedProps } from "./HandoverAcknowledgementShared.types";
import type { ReactNode } from "react";

type Props = Omit<HandoverAcknowledgementSharedProps, "frame" | "confirmedAt">;

/** The recipient's initials, or a tick when no initials are authored. */
export function AcknowledgementMark({
  input,
  accent,
  ink,
  container,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  if (input.acknowledgementMark === "initials") {
    return (
      <FitText
        fit={{ slotId: "initialsText", fieldPath: ["initialsText"], container }}
        text={input.initialsText}
        x={875}
        y={413}
        color={ink}
        width={48}
        fontSize={14}
        maxLines={1}
        normalizeWhitespace
        breakLongWords
      />
    );
  }
  return (
    <SketchedShape
      shape={{ kind: "path", d: "M888 403 l7 7 l15 -16" }}
      profile={tokens.sketch.shape}
      stroke={accent}
      strokeWidth={Math.min(6, scales.stroke(tokens.stroke.emphasis))}
      fill="none"
    />
  );
}
