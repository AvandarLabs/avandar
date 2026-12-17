import { propEq, prop } from "@avandar/utils";
import { Motion } from "../../../../motion";
import {
  VIDEO_FONT_REGISTRY,
  type VideoFontId,
} from "../../../../videoTheme/videoFontRegistry/VideoFonts";
import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HostLabels } from "../HostLabels";
import { CapacityGuide } from "./CapacityGuide";
import type { Input } from "../ComputeCapacityConsolidation.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  frame: number;
  accent: string;
};

/**
 * The height an emptied host's bay folds to. A curated capacity digit is
 * taller than the 8 unit legacy fold, so under a curated data face the bay
 * folds to 16 units, or keeps its capacity height when that is smaller.
 */
const FOLDED_BAY_HEIGHT = { legacy: 8, curated: 16 } as const;

/** The bay's height as an emptied host folds, under the data role's face. */
function _getBayHeight({
  fold,
  capacityHeight,
  dataFontId,
}: Readonly<{
  fold: number;
  capacityHeight: number;
  dataFontId: VideoFontId;
}>): number {
  const foldedHeight =
    /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
       A curated capacity digit is taller than the bay Classic folds to. */
    VIDEO_FONT_REGISTRY[dataFontId].source === "curated"
      ? Math.min(FOLDED_BAY_HEIGHT.curated, capacityHeight)
      : FOLDED_BAY_HEIGHT.legacy;
  return Motion.mix({ t: fold, from: capacityHeight, to: foldedHeight });
}

/** A common capacity scale persists while truly empty hosts fold. */
export function HostBay(props: Readonly<Props>): ReactNode {
  const { input, index, frame, accent } = props;
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const host = input.hosts[index];
  const capacityHeight =
    (host.capacityCpuHours /
      Math.max(...input.hosts.map(prop("capacityCpuHours")))) *
    110;
  const isEmpty = !input.jobs.some(propEq("finalHostId", host.id));
  const fold = isEmpty ? motion.reveal(frame, 108) : 0;
  const x = 55 + index * 215;
  const { fontId } = tokens.text.graphic.data;
  const height = _getBayHeight({ fold, capacityHeight, dataFontId: fontId });
  const bay = { x, y: 370 - height, width: 180, height };
  const strokeWidth = scales.stroke(tokens.stroke.hairline);
  const capacityBounds = {
    x: bay.x + strokeWidth / 2,
    y: bay.y + strokeWidth / 2,
    width: bay.width - strokeWidth,
    height: height - strokeWidth,
  };
  return (
    <g data-host={index} data-host-id={host.id}>
      <StockRect
        data-bay={index}
        {...bay}
        fill={tokens.color.surface}
        stroke={accent}
        strokeWidth={strokeWidth}
        strokeDasharray={
          isEmpty && frame >= 120 ? atomic.dash.even.join(" ") : undefined
        }
      />
      {input.showCapacityGuides ? (
        <CapacityGuide index={index} x={x} y={370 - capacityHeight} />
      ) : undefined}
      <HostLabels {...{ input, index, frame, capacityBounds }} />
    </g>
  );
}
