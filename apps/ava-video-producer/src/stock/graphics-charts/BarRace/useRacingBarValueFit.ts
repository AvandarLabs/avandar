import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { STOCK_LOOP_FRAMES } from "../../registry/legacyStockEntry";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getBarPoseFromProgress } from "./getBarLayoutFromPhase";
import { getRaceRampsFromFrame } from "./getRaceProgressFromFrame";
import type { TextFitHint } from "../../textFit/textFit.types";
import type {
  GetBarRaceValueStateResult,
  RacingBarData,
} from "./BarRace.types";

type ValuePose = { x: number; y: number; text: string };

/** Resolves the animated value's text and anchor from the painted bar. */
export function getRacingBarValuePose({
  value,
  y,
}: Readonly<Pick<GetBarRaceValueStateResult, "value" | "y">>): ValuePose {
  return { x: 220 + value * 6, y: y + 29, text: String(Math.round(value)) };
}

function _getLoopPoses({
  bar,
  motion,
}: Readonly<{
  bar: RacingBarData["bar"];
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
}>): readonly ValuePose[] {
  const poses = Array.from({ length: STOCK_LOOP_FRAMES }, (_, frame) => {
    const progress = getRaceRampsFromFrame({ frame, motion });
    const pose = getRacingBarValuePose(
      getBarPoseFromProgress({ bar, ...progress }),
    );
    return [`${pose.text}:${pose.x},${pose.y}`, pose] as const;
  });
  return [...new Map(poses).values()];
}

/** Checks the moving value at the same positions the renderer paints. */
export function useRacingBarValueFit({
  bar,
  barIndex,
  pose,
}: Readonly<{
  bar: RacingBarData["bar"];
  barIndex: number;
  pose: ValuePose;
}>): TextFitHint | undefined {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const collector = useTextFitCollector();
  const role = theme.semantic.text.graphic.code;
  const hint = { skip: true, slotId: `bars.${barIndex}.value` };
  const slot = getSingleLineSlotFromHint({
    item: "bar-race",
    tokenPath: "text.graphic.code",
    role,
    fontSize: role.fontSize,
    ...pose,
    hint: {
      slotId: hint.slotId,
      fieldPath: ["bars", barIndex],
      width: 140,
      bounds: STOCK_TEXT_CANVAS,
    },
  });
  if (VIDEO_FONT_REGISTRY[role.fontId].source !== "curated") {
    // Classic leaves the moving value unbounded and still records its font.
    collector?.report({ ...slot, text: "" });
    return hint;
  }
  const poses = collector ? [pose, ..._getLoopPoses({ bar, motion })] : [pose];
  const fits = poses.every((position) => {
    return measureSlotForPaint({ collector, slot: { ...slot, ...position } });
  });
  return fits ? hint : undefined;
}
