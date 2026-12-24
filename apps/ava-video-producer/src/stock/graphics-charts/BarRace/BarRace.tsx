import { getContentColorFromValue } from "../../theme/getContentColorFromValue/getContentColorFromValue";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BarGrid } from "./BarGrid";
import { BarLegend } from "./BarLegend";
import { WIDEST_LINE } from "./BarRace.constants";
import { BarRaceFooter } from "./BarRaceFooter";
import { BarRaceHeading } from "./BarRaceHeading";
import { getRaceProgressFromFrame } from "./getRaceProgressFromFrame";
import { RaceEntry } from "./RaceEntry";
import { getRaceDrawing } from "./raceGeometry/getRaceDrawing";
import { useCalloutType } from "./useCalloutType";
import type { Props } from "./BarRace.types";
import type { ReactNode } from "react";

/**
 * One race on one 0 to 100 scale. Each bar keeps its length, name and value
 * readable at every frame, also while it trades ranks with others.
 */
export function BarRace({
  input,
  frame,
  accent,
  id,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { bars } = input;
  const type = useCalloutType(bars);
  const progress = getRaceProgressFromFrame({ frame, motion });
  const widths = {
    leader: Math.min(shapes.stroke(tokens.stroke.outline), WIDEST_LINE),
    tick: Math.min(shapes.stroke(tokens.stroke.default), WIDEST_LINE),
  };
  const colors = bars.map(({ color }, index) => {
    return index === 0
      ? accent
      : getContentColorFromValue({ value: color, options: { tokens, accent } });
  });
  return (
    <g>
      <BarRaceHeading {...{ input, accent }} />
      <BarGrid />
      {getRaceDrawing({ bars, progress, widths }).map((drawing, index) => {
        return (
          <RaceEntry
            // The place in the list is what tells two equal names apart.
            key={index}
            id={`${id}-bar-${index}`}
            bar={bars[index]}
            barIndex={index}
            color={colors[index]}
            {...{ drawing, widths, type }}
          />
        );
      })}
      {input.showLegend ? <BarLegend {...{ bars, colors }} /> : null}
      <BarRaceFooter t={progress.t} />
    </g>
  );
}
