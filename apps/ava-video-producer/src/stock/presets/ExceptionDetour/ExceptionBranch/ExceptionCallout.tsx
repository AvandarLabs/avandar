import { getCueOpacity } from "../../../primitives/getCueOpacity";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EXCEPTION_CUE, EXCEPTION_READ_BY } from "../detourSchedule";
import { PlacedText } from "../PlacedText";
import type { DetourLayout } from "../useDetourLayout";
import type { ReactNode } from "react";

type Props = { frame: number; layout: DetourLayout };

/** The exception's name and its condition as one, beside the switch. */
export function ExceptionCallout({
  frame,
  layout: { exceptionName, condition },
}: Readonly<Props>): ReactNode {
  const { highlight } = GraphicThemeHooks.useGraphicTokens().color;
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const opacity = getCueOpacity({
    frame,
    cue: EXCEPTION_CUE,
    fullBy: EXCEPTION_READ_BY,
    step: reveal,
  });
  return (
    <>
      <PlacedText label={exceptionName} color={highlight} opacity={opacity} />
      <PlacedText label={condition} color={highlight} opacity={opacity} />
    </>
  );
}
