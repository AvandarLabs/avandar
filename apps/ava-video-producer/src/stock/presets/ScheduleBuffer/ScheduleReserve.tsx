import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getChartMotionProgressBounds } from "../legacy/getChartCounterRange";
import { formatScheduleValue } from "./formatScheduleValue";
import { getRemainingScheduleReserve } from "./getScheduleGeometryFromInputAndFrame";
import { ReserveHatching } from "./ReserveHatching";
import { ScheduleLabelSlot } from "./ScheduleLabelSlot";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { getScheduleGeometryFromInputAndFrame } from "./getScheduleGeometryFromInputAndFrame";
import type { Input } from "./ScheduleBuffer.schema";
import type { ReactNode } from "react";

type Props = {
  state: ReturnType<typeof getScheduleGeometryFromInputAndFrame>;
  input: Input;
  numSlots: number;
};

/** Covers every displayed tenth in the effective travel curve's output hull. */
function _getReserveTexts({
  input,
  theme,
}: Readonly<{ input: Readonly<Input>; theme: ResolvedVideoTheme }>): string[] {
  const progress = getChartMotionProgressBounds(theme, "travel");
  const start = getRemainingScheduleReserve({
    input,
    progress: progress.maximum,
  });
  const end = getRemainingScheduleReserve({
    input,
    progress: progress.minimum,
  });
  const firstTenth = Math.round(Number(formatScheduleValue(start)) * 10);
  const lastTenth = Math.round(Number(formatScheduleValue(end)) * 10);
  return Array.from({ length: lastTenth - firstTenth + 1 }, (_, index) => {
    return formatScheduleValue((firstTenth + index) / 10);
  });
}

/** Hatched reserve shortens by the interruption width, including to zero. */
export function ScheduleReserve({
  state,
  input,
  numSlots,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const theme = GraphicThemeHooks.useGraphicTheme();
  return (
    <g>
      <StockRect
        data-reserve-segment="true"
        data-remaining-reserve={Number(state.remaining.toFixed(5))}
        x={state.reserveX}
        y={310}
        width={state.reserveWidth}
        height={60}
        fill={tokens.color.surface}
        stroke={tokens.color.inactive}
        strokeDasharray={tokens.dash.pending.join(" ")}
      />
      <ReserveHatching x={state.reserveX} width={state.reserveWidth} />
      <ScheduleLabelSlot
        envelopeTexts={
          input.showValues ? _getReserveTexts({ input, theme }) : undefined
        }
        labelField={["scheduleLabels", "reserve"]}
        valueField={["reserveUnits"]}
        index={input.tasks.length}
        label={input.scheduleLabels.reserve}
        value={state.remaining}
        unitLabel={input.unitLabel}
        unitSlotId="reserve.unitLabel"
        showValues={input.showValues}
        targetX={state.reserveX + state.reserveWidth / 2}
        color={tokens.color.textMuted}
        numSlots={numSlots}
      />
    </g>
  );
}
