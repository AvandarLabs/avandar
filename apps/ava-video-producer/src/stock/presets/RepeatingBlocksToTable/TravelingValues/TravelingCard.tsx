import { useCopyFill } from "../../../primitives/RoomyLabel/useCardInk";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useSectionColor } from "../useSectionColor";
import type { Room } from "../layout.types";
import type { ReactNode } from "react";

type Props = {
  room: Room;
  accent: string;
  blockIndex: number;
  /** Whether it carries the words for something its section does not say. */
  isMissing: boolean;
  [data: `data-${string}`]: string;
};

/** The card a value moves on, in the color of its section. */
export function TravelingCard({
  room: { x, width, top, bottom },
  accent,
  blockIndex,
  isMissing,
  ...data
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const fill = useCopyFill();
  const stroke = useSectionColor({ blockIndex, accent });
  return (
    <SteadyRect
      {...data}
      {...{ x, y: top, width, height: bottom - top }}
      {...{ fill, stroke, strokeWidth }}
      rx={scales.corner(5)}
      strokeDasharray={isMissing ? atomic.dash.tight.join(" ") : undefined}
    />
  );
}
