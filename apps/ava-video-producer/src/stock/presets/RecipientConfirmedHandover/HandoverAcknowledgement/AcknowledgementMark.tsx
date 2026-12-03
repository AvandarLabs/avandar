import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HandoverCheckedLabel } from "../HandoverCheckedLabel";
import { type Props as HandoverAcknowledgementSharedProps } from "./HandoverAcknowledgementShared.types";
import type { ReactNode } from "react";

type Props = Omit<HandoverAcknowledgementSharedProps, "frame">;

/** The recipient's initials, or a tick when no initials are authored. */
export function AcknowledgementMark({
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  if (input.acknowledgementMark === "initials") {
    return <HandoverCheckedLabel slotId="initialsText" />;
  }
  return (
    <SketchedShape
      shape={{ kind: "path", d: "M875 542 l9 8 l17 -18" }}
      profile={tokens.sketch.shape}
      stroke={accent}
      strokeWidth={scales.stroke(tokens.stroke.emphasis)}
      fill="none"
    />
  );
}
