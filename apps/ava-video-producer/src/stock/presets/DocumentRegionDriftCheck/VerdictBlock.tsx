import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { getRoomyLabelLayout } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { useCopyFill } from "../../primitives/RoomyLabel/useCardInk";
import { useCardLineInk } from "../../primitives/RoomyLabel/useCardLineInk";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { SketchedShape } from "../../primitives/SketchedShape";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { VERDICT_CUE } from "./driftCues.constants";
import { getCenteredBaseline } from "./driftLayout.constants";
import type { Input } from "./DocumentRegionDriftCheck.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  isMatched: boolean;
};

/** The block, halfway between the two pages. */
const BLOCK = { x: 356, y: 204, width: 140, height: 152 };
const BAR = { x: BLOCK.x + 12, y: BLOCK.y + 12, width: 116, height: 6 };
/** The room of the words, from the bar to the bottom of the block. */
const WORDS = { width: 120, y: 242, bottom: 348, maxLines: 7 };
const WORDS_CENTER = 288;

/** What both rows mean together, said once in words. */
export function VerdictBlock({
  input,
  frame,
  accent,
  isMatched,
}: Readonly<Props>): ReactNode {
  const { color, corner, sketch, text } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const [ink, fill] = [useCardLineInk("copy"), useCopyFill()];
  const field = isMatched ? "matched" : "review";
  const room = { ...WORDS, text: input.labels[field] };
  const { fontSize, drop } = useRoomyType({ step: "xl", rooms: [room] });
  const role = text.graphic.data;
  const layout = getRoomyLabelLayout({ ...room, role, fontSize });
  const rise = layout ? getLastBaselineRise(layout) : 0;
  const centered = getCenteredBaseline({ center: WORDS_CENTER, fontSize });
  return frame < VERDICT_CUE ? null : (
    <g data-verdict={field}>
      <SteadyRect
        {...BLOCK}
        rx={scales.corner(corner.chip)}
        fill={fill}
        stroke={color.line}
        strokeWidth={strokeWidth}
      />
      <g data-verdict-accent="true">
        <SketchedShape
          shape={{ ...BAR, kind: "rect" }}
          profile={{ ...sketch.box, roughness: 0 }}
          fill={isMatched ? accent : color.highlight}
        />
      </g>
      <LabelInRoom
        {...{ ...room, fontSize }}
        color={ink}
        x={BLOCK.x + BLOCK.width / 2}
        y={Math.max(WORDS.y + drop, centered - rise / 2)}
        anchor="middle"
        fit={{ slotId: `labels.${field}`, fieldPath: ["labels", field] }}
      />
    </g>
  );
}
