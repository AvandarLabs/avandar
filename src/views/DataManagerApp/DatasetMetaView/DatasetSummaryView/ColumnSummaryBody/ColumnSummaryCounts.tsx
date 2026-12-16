import { useLingui } from "@lingui/react/macro";
import { Group, Text } from "@mantine/core";
import { clsx } from "clsx";
import css from "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/ColumnSummaryBody/ColumnSummaryBody.module.css";
import { formatColumnShare } from "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/formatColumnShare";
import type { ReactNode } from "react";

/** Above this share of empty cells, the missing count is worth flagging. */
const HIGH_MISSING_SHARE = 0.2;

type Props = {
  distinctValuesCount: number;
  missingShare: number;
};

/**
 * Distinct and missing count row rendered at the top of `ColumnSummaryBody`.
 */
export function ColumnSummaryCounts({
  distinctValuesCount,
  missingShare,
}: Readonly<Props>): ReactNode {
  const { t, i18n } = useLingui();

  return (
    <Group gap="xs" className={css.columnSummaryBodyCounts}>
      <Text component="span" className={css.columnSummaryBodyCount}>
        {t`${distinctValuesCount.toLocaleString(i18n.locale)} distinct`}
      </Text>
      {missingShare > 0 ? (
        <>
          <span aria-hidden className={css.columnSummaryBodySeparator}>
            ·
          </span>
          <Text
            component="span"
            className={clsx(
              css.columnSummaryBodyCount,
              missingShare > HIGH_MISSING_SHARE &&
                css.columnSummaryBodyCountHighMissing,
            )}
          >
            {t`${formatColumnShare(missingShare, i18n.locale)} missing`}
          </Text>
        </>
      ) : null}
    </Group>
  );
}
