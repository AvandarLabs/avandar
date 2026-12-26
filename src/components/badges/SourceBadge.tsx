import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Tooltip } from "@mantine/core";
import {
  IconBrandGoogle,
  IconDatabase,
  IconFileTypeCsv,
  IconFileTypePdf,
  IconFileTypeXls,
  IconTable,
  IconWorld,
} from "@tabler/icons-react";
import type { DatasetSource } from "$/models/datasets/DatasetSource/DatasetSource";
import type { MessageDescriptor } from "@lingui/core";
import type { IconProps } from "@tabler/icons-react";
import type { ComponentType } from "react";

type SourceBadgeVisual = {
  Icon: ComponentType<IconProps>;
  color: string;
  tooltip: MessageDescriptor;
};

const SOURCE_BADGE_VISUALS: Record<
  DatasetSource.SourceType,
  SourceBadgeVisual
> = {
  csv_file: { Icon: IconFileTypeCsv, color: "#666", tooltip: msg`From CSV` },
  xlsx_file: { Icon: IconFileTypeXls, color: "#666", tooltip: msg`From Excel` },
  google_sheets: {
    Icon: IconBrandGoogle,
    color: "#34a853",
    tooltip: msg`From Google Sheets`,
  },
  virtual: {
    Icon: IconTable,
    color: "#999",
    tooltip: msg`From derived dataset`,
  },
  open_data: {
    Icon: IconWorld,
    color: "#0072ce",
    tooltip: msg`From Open Data`,
  },
  pdf_file: { Icon: IconFileTypePdf, color: "#666", tooltip: msg`From PDF` },
  postgres_table: {
    Icon: IconDatabase,
    color: "#336791",
    tooltip: msg`From a database`,
  },
};

const FALLBACK_SOURCE_BADGE_VISUAL: SourceBadgeVisual = {
  Icon: IconTable,
  color: "#999",
  tooltip: msg`From dataset`,
};

type Props = {
  sourceType?: DatasetSource.SourceType;
  sourceName?: string;
  size?: number;
};

/** Displays a tooltipped icon identifying a dataset's origin source type. */
export function SourceBadge({
  sourceType,
  sourceName,
  size = 18,
}: Props): JSX.Element | undefined {
  const { i18n } = useLingui();
  if (!sourceType) {
    return undefined;
  }

  const { Icon, color, tooltip } = Object.hasOwn(
    SOURCE_BADGE_VISUALS,
    sourceType,
  )
    ? SOURCE_BADGE_VISUALS[sourceType]
    : FALLBACK_SOURCE_BADGE_VISUAL;
  const tooltipText = i18n._(tooltip);
  const label = sourceName ? `${tooltipText} (${sourceName})` : tooltipText;

  return (
    <Tooltip label={label} withArrow>
      <Icon size={size} color={color} />
    </Tooltip>
  );
}
