import { Trans, useLingui } from "@lingui/react/macro";
import { Loader, TextInput } from "@mantine/core";
import { IconSearch } from "@tabler/icons-react";
import { useDeferredValue, useState } from "react";
import { AppListPane } from "@/components/layouts/AppListPane/AppListPane";
import { DatasetNavbarBody } from "@/views/DataManagerApp/DatasetNavbar/DatasetNavbarBody";
import { useDatasetNavbarData } from "@/views/DataManagerApp/DatasetNavbar/useDatasetNavbarData";
import type { Crosswalk } from "$/models/crosswalks/Crosswalk/Crosswalk";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { ReactNode } from "react";

/**
 * Below this many datasets the list is short enough to read in one pass, so
 * the filter field would cost a line and save nothing.
 */
const FILTER_VISIBLE_THRESHOLD = 8;

type Props = {
  datasets: Dataset.T[];
  /** Dictionaries listed in their own group below the datasets. */
  dictionaries?: readonly DataDictionary.T[];
  /** Crosswalks listed in their own group below the dictionaries. */
  crosswalks?: readonly Crosswalk.T[];
  isLoading: boolean;
  className?: string;
};

const NO_DICTIONARIES: readonly DataDictionary.T[] = [];
const NO_CROSSWALKS: readonly Crosswalk.T[] = [];

/**
 * The master pane of Data Sources: every dataset, dictionary, and crosswalk in
 * the workspace, datasets grouped by where they came from.
 *
 * The grouping is withheld while the workspace has only one kind of source,
 * because a single heading over every row labels nothing. The filter is
 * withheld on the same principle while the list is short.
 */
export function DatasetNavbar({
  datasets,
  dictionaries = NO_DICTIONARIES,
  crosswalks = NO_CROSSWALKS,
  isLoading,
  className,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const [filter, setFilter] = useState("");
  const deferredFilter = useDeferredValue(filter);
  const navbarData = useDatasetNavbarData({
    datasets,
    dictionaries,
    crosswalks,
    filter: deferredFilter,
  });

  return (
    <AppListPane
      className={className}
      title={<Trans>All data</Trans>}
      count={isLoading ? undefined : navbarData.totalCount}
      action={isLoading ? <Loader size={14} /> : null}
      filter={
        navbarData.totalCount >= FILTER_VISIBLE_THRESHOLD ? (
          <TextInput
            aria-label={t`Filter data`}
            placeholder={t`Filter data`}
            leftSection={<IconSearch size={14} stroke={1.6} />}
            size="xs"
            value={filter}
            onChange={(event) => {
              setFilter(event.currentTarget.value);
            }}
          />
        ) : null
      }
    >
      <DatasetNavbarBody isLoading={isLoading} data={navbarData} />
    </AppListPane>
  );
}
