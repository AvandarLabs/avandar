import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Text } from "@mantine/core";
import { IconFilterOff } from "@tabler/icons-react";
import { match } from "ts-pattern";
import { DataPageFilters } from "$/models/DataPage/filters/DataPageFilters/DataPageFilters";
import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors";
import { useSetupDatasets } from "@/views/DataPageView/gadgets/GadgetSetup/useSetupDatasets";
import { followPageFilter } from "@/views/DataPageView/page/filters/followPageFilter/followPageFilter";
import { focusBlock } from "./focusBlock";
import css from "./GadgetFrame.module.css";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import type { GadgetBlockChanges } from "@/views/DataPageView/widgets/updateGadgetBlock";
import type { ReactNode } from "react";

type Skipped = BlockFilterScope["skipped"][number];

type Props = {
  /** The block that is on screen, which these lines speak about. */
  block: DataPageDocument.GadgetBlock;
  /** The block as it is now, which the buttons change. */
  currentBlock: DataPageDocument.GadgetBlock;
  skipped: readonly Skipped[];
  /** The page's filters. */
  filters: readonly DataPageDocument.Filter[];
  /** Only the author is told why, and can do something about it. */
  isAuthor: boolean;
  /** Absent where the block cannot be changed, as is `onChangeFilter`. */
  onChange?: (changes: GadgetBlockChanges) => void;
  onChangeFilter?: (filter: DataPageDocument.Filter) => void;
};

/** Data of the block that has a field of a filter's name, not yet filtered. */
type UnlinkedData = {
  datasetId: string;
  name: string;
  columnNames: string[];
};

type Line = {
  skipped: readonly Skipped[];
  unlinked?: UnlinkedData;
};

function _findUnlinkedData({
  filter,
  datasetIds,
  datasets,
}: Readonly<{
  filter: DataPageDocument.Filter;
  datasetIds: readonly string[];
  datasets: ReturnType<typeof useSetupDatasets>;
}>): UnlinkedData | undefined {
  const names = filter.targets.flatMap((target) => {
    return "datasetId" in target ? [target.columnName.toLowerCase()] : [];
  });
  const found = datasets.find(({ id, columns }) => {
    return (
      datasetIds.includes(id) &&
      columns.some((column) => {
        return names.includes(column.name.toLowerCase());
      })
    );
  });
  return (
    found && {
      datasetId: found.id,
      name: found.name,
      columnNames: found.columns
        .filter(({ detectedDataType }) => {
          return detectedDataType !== "LIST";
        })
        .map(({ name }) => {
          return name;
        }),
    }
  );
}

/**
 * One line for filters that are skipped for the same reason, and otherwise one
 * each. Readers are given no reasons, so theirs share a line.
 */
function _makeLines({
  skipped,
  isAuthor,
  getUnlinked,
}: Readonly<{
  skipped: readonly Skipped[];
  isAuthor: boolean;
  getUnlinked: (filterId: string) => UnlinkedData | undefined;
}>): Line[] {
  if (!isAuthor) {
    return [
      skipped.filter(({ reason }) => {
        return reason !== "own_filter";
      }),
      skipped.filter(({ reason }) => {
        return reason === "own_filter";
      }),
    ]
      .filter((group) => {
        return group.length > 0;
      })
      .map((group) => {
        return { skipped: group };
      });
  }
  const lines = skipped.map((filter) => {
    return {
      skipped: [filter],
      unlinked:
        filter.reason === "not_linked"
          ? getUnlinked(filter.filterId)
          : undefined,
    };
  });
  const isShared = lines.every((line) => {
    return (
      line.skipped[0]!.reason === skipped[0]!.reason &&
      line.unlinked?.datasetId === lines[0]!.unlinked?.datasetId
    );
  });
  return isShared && lines.length > 0
    ? [{ skipped, unlinked: lines[0]!.unlinked }]
    : lines;
}

/** Why the author's block did not follow, where there is something to say. */
function _Reason({
  line,
  names,
  isMap,
}: Readonly<{ line: Line; names: string; isMap: boolean }>): ReactNode {
  const count = line.skipped.length;
  const dataName = line.unlinked?.name;
  return match(line.skipped[0]!.reason)
    .with("no_field", () => {
      return <Trans>This data has no {names}.</Trans>;
    })
    .with("not_linked", () => {
      return dataName === undefined ? null : (
        <Trans>
          The {names} in {dataName} isn't linked yet.
        </Trans>
      );
    })
    .with("turned_off", () => {
      return plural(count, {
        one: "It is turned off for this block.",
        other: "They are turned off for this block.",
      });
    })
    .with("totals_only", () => {
      return <Trans>This block only has totals.</Trans>;
    })
    .with("not_supported", () => {
      return isMap ? <Trans>Maps don't follow filters yet.</Trans> : null;
    })
    .with("own_filter", () => {
      return <Trans>This block has its own.</Trans>;
    })
    .exhaustive();
}

/** What the author can do so that the block follows after all. */
function _Actions({
  line,
  currentBlock,
  filters,
  onChange,
  onChangeFilter,
}: Readonly<
  Pick<Props, "currentBlock" | "filters" | "onChange" | "onChangeFilter"> & {
    line: Line;
  }
>): ReactNode {
  const { t } = useLingui();
  const { unlinked } = line;
  const { reason } = line.skipped[0]!;
  const isSingle = line.skipped.length === 1;
  if (reason === "turned_off" && onChange) {
    return line.skipped.map(({ filterId, label }) => {
      return (
        <Button
          key={filterId}
          variant="default"
          size="compact-xs"
          aria-label={t`Turn on ${label}`}
          onClick={(event) => {
            focusBlock(event.currentTarget);
            onChange({
              pageFilters: followPageFilter({
                pageFilters: currentBlock.pageFilters,
                filterId,
                isFollowed: true,
                filterIds: filters.map(({ id }) => {
                  return id;
                }),
              }),
            });
          }}
        >
          {isSingle ? <Trans>Turn on</Trans> : <Trans>Turn on {label}</Trans>}
        </Button>
      );
    });
  }
  if (reason !== "not_linked" || !unlinked || !onChangeFilter) {
    return null;
  }
  return line.skipped.map(({ filterId, label }) => {
    const filter = filters.find(({ id }) => {
      return id === filterId;
    });
    return filter ? (
      <Button
        key={filterId}
        variant="default"
        size="compact-xs"
        onClick={(event) => {
          focusBlock(event.currentTarget);
          onChangeFilter(
            DataPageFilters.addDataset({
              filter,
              datasetId: unlinked.datasetId,
              columnNames: unlinked.columnNames,
            }),
          );
        }}
      >
        {isSingle ? (
          <Trans>Filter this too</Trans>
        ) : (
          <Trans>Filter {label} too</Trans>
        )}
      </Button>
    ) : null;
  });
}

function _Lines({
  getUnlinked,
  ...props
}: Readonly<
  Props & { getUnlinked: (filterId: string) => UnlinkedData | undefined }
>): ReactNode {
  const { i18n } = useLingui();
  const { block, skipped, isAuthor } = props;
  const lines = _makeLines({ skipped, isAuthor, getUnlinked });
  return lines.map((line) => {
    const names = new Intl.ListFormat(i18n.locale, {
      type: "disjunction",
    }).format(
      line.skipped.map(({ label }) => {
        return label;
      }),
    );
    return (
      <Group
        key={line.skipped[0]!.filterId}
        gap={6}
        wrap="wrap"
        className={css.filterLine}
      >
        <IconFilterOff size={14} aria-hidden />
        <Text span inherit>
          {line.skipped[0]!.reason === "own_filter" ? (
            <Trans>Not filtered by the page's {names}.</Trans>
          ) : (
            <Trans>Not filtered by {names}.</Trans>
          )}
        </Text>
        {isAuthor ? (
          <>
            {" "}
            <Text span inherit>
              <_Reason
                line={line}
                names={names}
                isMap={block.kind === "map"}
              />
            </Text>
            <_Actions line={line} {...props} />
          </>
        ) : null}
      </Group>
    );
  });
}

/**
 * Reads the workspace's data, to name the data that has a field of a filter's
 * name and to filter it too.
 */
function _UnlinkedLines(props: Readonly<Props>): ReactNode {
  const datasets = useSetupDatasets();
  const datasetIds =
    GadgetDescriptors.openBlock(props.block)?.sources.datasetIds ?? [];
  return (
    <_Lines
      {...props}
      getUnlinked={(filterId) => {
        const filter = [
          ...props.filters,
          ...(props.block.ownFilters ?? []),
        ].find(({ id }) => {
          return id === filterId;
        });
        return filter && _findUnlinkedData({ filter, datasetIds, datasets });
      }}
    />
  );
}

/** Says which filters in use did not change a block, so that none is silent. */
export function SkippedFilterLines(props: Readonly<Props>): ReactNode {
  const needsData =
    props.isAuthor &&
    props.skipped.some(({ reason }) => {
      return reason === "not_linked";
    });
  return needsData ? (
    <_UnlinkedLines {...props} />
  ) : (
    <_Lines
      {...props}
      getUnlinked={() => {
        return undefined;
      }}
    />
  );
}
