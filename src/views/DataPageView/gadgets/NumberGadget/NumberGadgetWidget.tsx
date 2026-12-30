import { formatNumber } from "@avandar/utils";
import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { formatChartNumber } from "@/lib/ui/viz/formatChartNumber/formatChartNumber";
import { useGadgetResult } from "@/views/DataPageView/gadgets/data/useGadgetResult/useGadgetResult";
import { getNumberFromResult } from "./getNumberFromResult/getNumberFromResult";
import css from "./NumberGadgetWidget.module.css";
import type { NumberGadgetSettings } from "$/models/DataPage/gadgets/NumberGadgetDescriptor/NumberGadgetDescriptor";
import type { GadgetWidgetProps } from "@/views/DataPageView/gadgets/GadgetView.types";
import type { ReactNode } from "react";

function _formatValue(value: number | string): string {
  return typeof value === "string"
    ? value
    : Number.isInteger(value)
      ? formatNumber(value, { maximumFractionDigits: 0 })
      : formatChartNumber(value);
}

/** Draws the value; the surrounding frame supplies its label. */
export function NumberGadgetWidget({
  block,
  settings,
  data,
  filters,
}: GadgetWidgetProps<NumberGadgetSettings>): ReactNode {
  const { load, isPlaceholderData } = useGadgetResult({
    block,
    data,
    filters,
    isReady: true,
  });
  if (
    (load?.status !== "ready" && load?.status !== "paused") ||
    load.result?.type !== "rows"
  ) {
    return null;
  }
  const value = getNumberFromResult(load.result.rows, settings.valueColumn);
  if (value === undefined && isPlaceholderData) {
    return null;
  }
  if (value === undefined) {
    return (
      <Text c="dimmed" size="sm">
        <Trans>No value</Trans>
      </Text>
    );
  }
  const formatted = _formatValue(value);
  const unit = settings.unit ?? "";
  const before = settings.unitPosition === "before";
  const separator = before && unit === "$" ? "" : " ";
  return (
    <Text component="div" className={css.value}>
      {unit && before ? (
        <>
          <span className={css.unit}>{unit}</span>
          {separator}
        </>
      ) : null}
      {formatted}
      {unit && !before ? (
        <>
          {" "}
          <span className={css.unit}>{unit}</span>
        </>
      ) : null}
    </Text>
  );
}
