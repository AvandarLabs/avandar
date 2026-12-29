import { useLingui } from "@lingui/react/macro";
import css from "@/views/GisApp/panels/LegendPanel/MapLegend/SizeLegend/SizeLegend.module.css";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { ReactNode } from "react";
import { prop } from "@avandar/utils";

type Props = {
  sizeStops: readonly MapLayer.SizeLegendStop[];
};

type SizeLegendMetrics = {
  maxRadius: number;
  bottom: number;
  labelX: number;
  firstLabel: string;
  lastLabel: string;
};

function _getSizeLegendMetrics(
  sizeStops: readonly MapLayer.SizeLegendStop[],
): SizeLegendMetrics {
  const maxRadius = Math.max(
    ...sizeStops.map(prop("radiusPx")),
  );
  return {
    maxRadius,
    bottom: maxRadius * 2,
    labelX: maxRadius * 2 + 12,
    firstLabel: sizeStops.at(0)?.label ?? "",
    lastLabel: sizeStops.at(-1)?.label ?? "",
  };
}

function _renderSizeStop({
  stop,
  metrics,
}: Readonly<{
  stop: MapLayer.SizeLegendStop;
  metrics: Readonly<{ maxRadius: number; bottom: number; labelX: number }>;
}>): ReactNode {
  const { maxRadius, bottom, labelX } = metrics;
  const centerY = bottom - stop.radiusPx;
  return (
    <g key={`${stop.value}-${stop.radiusPx}-${stop.label}`}>
      <circle
        className={css.sizeLegendCircle}
        cx={maxRadius}
        cy={centerY}
        r={stop.radiusPx}
      />
      <line
        className={css.sizeLegendLeader}
        x1={maxRadius + stop.radiusPx}
        x2={labelX}
        y1={centerY}
        y2={centerY}
      />
      <text
        className={css.sizeLegendLabel}
        dominantBaseline="middle"
        x={labelX + 4}
        y={centerY}
      >
        {stop.label}
      </text>
    </g>
  );
}

/**
 * Renders frozen proportional-symbol stops as bottom-aligned nested circles.
 */
export function SizeLegend({ sizeStops }: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const metrics = _getSizeLegendMetrics(sizeStops);
  const { bottom, labelX, firstLabel, lastLabel } = metrics;
  const accessibleLabel =
    sizeStops.length === 1
      ? t`Symbol size ${firstLabel}`
      : t`Symbol sizes from ${firstLabel} to ${lastLabel}`;

  return (
    <svg
      aria-label={accessibleLabel}
      className={css.sizeLegend}
      role="img"
      viewBox={`0 0 ${labelX + 72} ${bottom + 4}`}
    >
      {sizeStops.map((stop) => {
        return _renderSizeStop({ stop, metrics });
      })}
    </svg>
  );
}
