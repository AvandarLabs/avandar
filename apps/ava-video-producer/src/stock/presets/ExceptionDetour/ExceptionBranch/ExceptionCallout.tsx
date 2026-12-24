import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  CONDITION_CUE,
  EXCEPTION_CUE,
  EXCEPTION_READ_BY,
} from "../detourSchedule";
import { getCueOpacity } from "../getCueOpacity";
import { PlacedText } from "../PlacedText";
import type { DetourLayout } from "../useDetourLayout";
import type { ReactNode } from "react";

type Props = { frame: number; layout: DetourLayout };

/** The exception's name and then its condition, beside the switch. */
export function ExceptionCallout({
  frame,
  layout: { exceptionName, condition },
}: Readonly<Props>): ReactNode {
  const { highlight } = GraphicThemeHooks.useGraphicTokens().color;
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  return [
    { label: exceptionName, cue: EXCEPTION_CUE },
    { label: condition, cue: CONDITION_CUE },
  ].map(({ label, cue }) => {
    return (
      <PlacedText
        key={cue}
        label={label}
        color={highlight}
        opacity={getCueOpacity({
          frame,
          cue,
          fullBy: EXCEPTION_READ_BY,
          step: reveal,
        })}
      />
    );
  });
}
