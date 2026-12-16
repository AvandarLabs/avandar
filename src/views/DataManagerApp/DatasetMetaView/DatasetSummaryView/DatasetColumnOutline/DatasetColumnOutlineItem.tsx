import { useLingui } from "@lingui/react/macro";
import { Anchor, Group, Text } from "@mantine/core";
import { clsx } from "clsx";
import css from "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/DatasetColumnOutline/DatasetColumnOutline.module.css";
import { buildShortDataTypeLabel } from "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/datasetSummaryLabels";
import { makeColumnSectionIdFromColumnName } from "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/makeColumnSectionIdFromColumnName";
import type { ReactNode } from "react";

type Props = {
  columnName: string;
  dataType: string;
  isActive: boolean;
};

/**
 * One column entry inside `DatasetColumnOutline` that scrolls to its section.
 */
export function DatasetColumnOutlineItem({
  columnName,
  dataType,
  isActive,
}: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  const sectionId = makeColumnSectionIdFromColumnName(columnName);

  return (
    <Anchor
      href={`#${sectionId}`}
      className={clsx(
        css.datasetColumnOutlineLink,
        isActive && css.datasetColumnOutlineLinkActive,
      )}
      aria-current={isActive ? "true" : undefined}
      onClick={(event) => {
        event.preventDefault();
        document
          .getElementById(sectionId)
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }}
    >
      <Group gap="xs" wrap="nowrap" align="baseline">
        <Text size="xs" className={css.datasetColumnOutlineLinkName} truncate>
          {columnName}
        </Text>
        <Text size="xs" className={css.datasetColumnOutlineLinkType}>
          {buildShortDataTypeLabel(dataType, i18n)}
        </Text>
      </Group>
    </Anchor>
  );
}
