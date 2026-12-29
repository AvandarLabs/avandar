import { Trans } from "@lingui/react/macro";
import { Badge, Group, Tooltip as MantineTooltip } from "@mantine/core";
import { IconArrowMerge, IconBook } from "@tabler/icons-react";
import { OfflineUnavailableTooltipLabel } from "@/components/offline/OfflineUnavailableTooltipLabel";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import css from "@/views/DataManagerApp/DatasetNavbar/DatasetNavbar.module.css";
import { DatasetNavbarName } from "@/views/DataManagerApp/DatasetNavbar/DatasetNavbarName";
import { DatasetParseStatusIndicator } from "@/views/DataManagerApp/DatasetParseStatusIndicator";
import { DatasetSourceIcon } from "@/views/DataManagerApp/DatasetSourceIcon";
import type { Crosswalk } from "$/models/crosswalks/Crosswalk/Crosswalk";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetSource } from "$/models/datasets/DatasetSource/DatasetSource";
import type { NavLinkProps } from "@avandar/ui";
import type { ReactNode } from "react";

/** A row link rendered by `NavLinkList` inside `DatasetNavbar`. */
export type DatasetNavbarLink = NavLinkProps & { key: string };

/** A group of dataset rows sharing one source type in `DatasetNavbar`. */
export type DatasetGroup = {
  sourceType: DatasetSource.SourceType;
  links: readonly DatasetNavbarLink[];
};

/**
 * The dataset's name in its row, with a tooltip when it is unavailable
 * offline.
 */
function _makeDatasetNameText({
  dataset,
  isOfflineUnavailable,
}: {
  dataset: Dataset.T;
  isOfflineUnavailable: boolean;
}): ReactNode {
  return (
    <DatasetNavbarName
      name={dataset.name}
      tooltipLabel={
        isOfflineUnavailable ? <OfflineUnavailableTooltipLabel /> : undefined
      }
    />
  );
}

/** Builds a navigation row for one dataset in `DatasetNavbar`. */
export function makeNavLinkFromDataset(
  options: Readonly<{
    workspaceSlug: string;
    dataset: Dataset.T;
    isOfflineUnavailable: boolean;
    showOfflineBadge: boolean;
  }>,
): DatasetNavbarLink {
  const { workspaceSlug, dataset, isOfflineUnavailable, showOfflineBadge } =
    options;
  const nameText = _makeDatasetNameText({ dataset, isOfflineUnavailable });

  // Destination only, not the whole `AppLink`. Spreading it carried two
  // fields a nav row must not have: `isAvailableOffline`, a routing fact that
  // React rejects on the anchor it lands on, and `key`, which names the
  // *route* and is therefore the same constant for every dataset.
  const { to, params } = AppLinks.dataManagerDatasetView({
    workspaceSlug,
    datasetId: dataset.id,
    datasetName: dataset.name,
  });

  const link = {
    key: dataset.id,
    to,
    params,
    className: css.datasetNavbarLink,
    leftSection: <DatasetSourceIcon sourceType={dataset.sourceType} />,
    label: showOfflineBadge ? (
      <Group gap="xs" wrap="nowrap" justify="space-between">
        {nameText}
        <MantineTooltip
          label={<Trans>This dataset is fully available offline</Trans>}
        >
          <Badge size="xs" color="teal" variant="light">
            <Trans>Offline</Trans>
          </Badge>
        </MantineTooltip>
      </Group>
    ) : (
      nameText
    ),
    rightSection: <DatasetParseStatusIndicator datasetId={dataset.id} />,
    disabled: isOfflineUnavailable,
  };
  return link as DatasetNavbarLink;
}

/** Builds a navigation row for one dictionary in `DatasetNavbar`. */
export function makeNavLinkFromDictionary(
  options: Readonly<{
    workspaceSlug: string;
    dictionary: DataDictionary.T;
  }>,
): DatasetNavbarLink {
  const { workspaceSlug, dictionary } = options;
  const { to, params } = AppLinks.dataManagerDictionaryView({
    workspaceSlug,
    dictionaryId: dictionary.id,
    dictionaryName: dictionary.name,
  });
  return {
    key: dictionary.id,
    to,
    params,
    className: css.datasetNavbarLink,
    leftSection: <IconBook size={16} stroke={1.6} aria-hidden />,
    label: <DatasetNavbarName name={dictionary.name} />,
  } as DatasetNavbarLink;
}

/** Builds a navigation row for one crosswalk in `DatasetNavbar`. */
export function makeNavLinkFromCrosswalk(
  options: Readonly<{
    workspaceSlug: string;
    crosswalk: Crosswalk.T;
  }>,
): DatasetNavbarLink {
  const { workspaceSlug, crosswalk } = options;
  const { to, params } = AppLinks.dataManagerCrosswalkView({
    workspaceSlug,
    crosswalkId: crosswalk.id,
    crosswalkName: crosswalk.name,
  });
  return {
    key: crosswalk.id,
    to,
    params,
    className: css.datasetNavbarLink,
    leftSection: <IconArrowMerge size={16} stroke={1.6} aria-hidden />,
    label: <DatasetNavbarName name={crosswalk.name} />,
  } as DatasetNavbarLink;
}
