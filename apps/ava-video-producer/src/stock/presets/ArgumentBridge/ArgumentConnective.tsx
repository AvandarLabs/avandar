import { getCueOpacity } from "../../primitives/getCueOpacity";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CENTER_X, FIRST_LENGTH, STUB_GAP } from "./argumentLayout.constants";
import {
  CONNECTIVE_CUE,
  CONNECTIVE_READ_BY,
  STUB_CONTACT,
  STUB_CUE,
} from "./argumentSchedule";
import { PlacedText } from "./PlacedText";
import { UprightLine } from "./UprightLine";
import type { ArgumentLayout } from "./useArgumentLayout";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  id: string;
  accent: string;
  layout: ArgumentLayout;
  isSuggested: boolean;
};

/**
 * The words that say how the reasons carry the conclusion. A stub grows from
 * the joined rail to their place first.
 */
export function ArgumentConnective({
  frame,
  id,
  accent,
  layout,
  isSuggested,
}: Readonly<Props>): ReactNode {
  const { positive } = GraphicThemeHooks.useGraphicTokens().color;
  const { reveal, travel } = GraphicThemeHooks.useGraphicMotion();
  return (
    <>
      {frame >= STUB_CUE ? (
        <g data-argument-stub="connector">
          <UprightLine
            id={`${id}-connector-stub`}
            accent={accent}
            x={CENTER_X}
            bottom={layout.railY}
            top={layout.connective.bottom + STUB_GAP}
            width={layout.lineWidth}
            firstLength={layout.railWidth / 2 + FIRST_LENGTH}
            progress={getSteadyProgress({
              frame,
              from: STUB_CUE - 1,
              to: STUB_CONTACT,
              easing: travel.easing,
            })}
            isSuggested={isSuggested}
          />
        </g>
      ) : null}
      <g
        data-connector="true"
        opacity={getCueOpacity({
          frame,
          cue: CONNECTIVE_CUE,
          fullBy: CONNECTIVE_READ_BY,
          step: reveal,
        })}
      >
        <PlacedText label={layout.connective} color={positive} />
      </g>
    </>
  );
}
