import { formatNumber } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { Group, Stack } from "@mantine/core";
import { NumberColumnStat } from "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/columnVisuals/NumberColumnStat";
import { NumberRangeBar } from "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/columnVisuals/NumberRangeBar/NumberRangeBar";
import type { ColumnSummary } from "@/clients/datasets/DatasetQueryClient";
import type { ReactNode } from "react";

type Props = {
  summary: ColumnSummary & { type: "number" };
  totalRows: number;
  dataType: string;
};

function _formatCompactNumber(value: number): string {
  if (!Number.isFinite(value)) {
    return "–";
  }
  if (Math.abs(value) >= 10_000) {
    return formatNumber(value, { maximumFractionDigits: 0 });
  }
  if (Number.isInteger(value)) {
    return formatNumber(value, {
      maximumFractionDigits: 0,
      useGrouping: false,
    });
  }
  return formatNumber(value, { maximumFractionDigits: 2 });
}

/**
 * Visual block for numeric columns. A min→max range bar with the
 * average plotted as a marker tick. Communicates "where does the
 * average sit inside the range": the question analysts most often
 * have looking at a fresh numeric column.
 */
export function NumberColumnSummary({ summary, dataType }: Props): ReactNode {
  const { t } = useLingui();
  const { minValue, maxValue, averageValue, stdDev } = summary;
  const minLabel = _formatCompactNumber(minValue);
  const maxLabel = _formatCompactNumber(maxValue);

  return (
    <Stack gap="xs">
      <NumberRangeBar
        minValue={minValue}
        maxValue={maxValue}
        averageValue={averageValue}
        stdDev={stdDev}
        minLabel={minLabel}
        maxLabel={maxLabel}
      />

      <Group gap="lg" mt="xs">
        <NumberColumnStat label={t`min`} value={minLabel} />
        <NumberColumnStat
          label={t`avg`}
          value={_formatCompactNumber(averageValue)}
          accent
        />
        <NumberColumnStat label={t`max`} value={maxLabel} />
        {Number.isFinite(stdDev) ? (
          <NumberColumnStat
            label={t`stddev`}
            value={_formatCompactNumber(stdDev)}
          />
        ) : null}
        <NumberColumnStat
          label={t`kind`}
          value={dataType === "bigint" ? t`integer` : t`decimal`}
        />
      </Group>
    </Stack>
  );
}
