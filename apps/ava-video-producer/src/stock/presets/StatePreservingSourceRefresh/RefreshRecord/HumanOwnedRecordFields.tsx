import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HumanWords } from "./HumanWords";
import type { Input } from "../StatePreservingSourceRefresh.schema";
import type { ReactNode } from "react";

type Props = {
  record: Input["records"][number];
  index: number;
  accent: string;
  /** The top edge of the case. */
  top: number;
};

const PANEL = { left: 610, width: 290, height: 88 };
/** Between the edge of a case and what people own in it. */
const MARGIN = 5;
/** The line that keeps the source's side apart from people's. */
const DIVIDER_X = 598;
/** What people decided about a case. No refresh ever touches it. */
export function HumanOwnedRecordFields({
  record,
  index,
  accent,
  top,
}: Readonly<Props>): ReactNode {
  const { color, corner, sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const edge = useCappedStroke("hairline");
  const strokeWidth = useCappedStroke("default");
  const radius = scales.corner(corner.chip);
  const container = { ...PANEL, top: top + MARGIN, radius, stroke: edge / 2 };
  const { left, width, height } = PANEL;
  return (
    <>
      <SteadyRect
        data-human-pin={record.id}
        {...{ width, height }}
        x={left}
        y={container.top}
        rx={radius}
        fill={color.elevated}
        stroke={accent}
        strokeWidth={edge}
      />
      <HumanWords {...{ record, index, container }} />
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${DIVIDER_X} ${container.top} v${height}`,
        }}
        profile={sketch.shape}
        stroke={accent}
        strokeWidth={strokeWidth}
      />
    </>
  );
}
