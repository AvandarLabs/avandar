import { useCopyFill } from "../../../primitives/RoomyLabel/useCardInk";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { KEY } from "../triagePlaces.constants";
import { KeyNumber } from "./KeyNumber";
import type { ComponentProps, ReactNode } from "react";

type Props = ComponentProps<typeof KeyNumber> & {
  ringColor: string;
  ringData?: { [name: `data-${string}`]: string };
};

/** The heaviest ring that leaves the number and the neighbors free. */
const HEAVIEST = 2;

/** The number of a row in a ring: at its row, on its way or in its seat. */
export function TriageKey({
  ringColor,
  ringData,
  ...number
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const { x, y } = number.at;
  return (
    <>
      <SteadyShape
        shape={{ kind: "circle", cx: x, cy: y, r: KEY.radius }}
        profile={sketch.shape}
        fill={useCopyFill()}
        stroke={ringColor}
        strokeWidth={Math.min(useCappedStroke("hairline"), HEAVIEST)}
        {...ringData}
      />
      <KeyNumber {...number} />
    </>
  );
}
