import { Trans } from "@lingui/react/macro";
import { Badge } from "@mantine/core";
import type { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig";
import type { PublishSliceDataset } from "@/views/DashboardApp/DashboardShareModal/PublishSliceSection/PublishSliceSection.types";
import type { ReactNode } from "react";

/** Status badge summarizing the active publication slice mode for a dataset. */
export function PublishSliceBadge({
  dataset,
  slice,
}: Readonly<{
  dataset: PublishSliceDataset;
  slice: PublishSliceConfig.T;
}>): ReactNode {
  const isCustom = slice.mode === "custom";
  const defaultIncludesAllColumns =
    dataset.treatAsAllColumns ||
    (dataset.columns.length > 0 &&
      dataset.queriedColumns.length === dataset.columns.length);
  const allColumns =
    slice.mode === "all_columns" ||
    (slice.mode === "queried" && defaultIncludesAllColumns);
  const color = isCustom
    ? "blue"
    : dataset.isMapOnly
      ? "neutral"
      : allColumns
        ? "yellow"
        : "teal";
  return (
    <Badge size="xs" variant="light" color={color}>
      {isCustom ? (
        <Trans>Custom</Trans>
      ) : dataset.isMapOnly ? (
        <Trans>Maps</Trans>
      ) : allColumns ? (
        <Trans>All columns</Trans>
      ) : (
        <Trans>Narrowest</Trans>
      )}
    </Badge>
  );
}
