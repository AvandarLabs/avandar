import { isDefined, propEq } from "@avandar/utils";
import { Combobox, useCombobox } from "@mantine/core";
import { useEffect, useRef } from "react";
import { computeSqlScope } from "@/components/sql/sql-helpers/computeSqlScope/computeSqlScope";
import css from "./PillEditPopover.module.css";
import { PillEditPopoverOptions } from "./PillEditPopoverOptions";
import type { PillEditOption } from "./PillEditPopoverOptions";
import type { SqlPillClickInfo } from "@/components/sql/sql-helpers/createSqlDisplayCodeMirrorExtension";
import type { SqlDisplayCatalog } from "@/components/sql/sql-helpers/sqlDisplay.types";

type Props = {
  pill: SqlPillClickInfo | null;
  catalog: SqlDisplayCatalog;
  sql: string;
  onClose: () => void;
  onSelect: (replacement: { insert: string }) => void;
};

function _buildDatasetOptions(catalog: SqlDisplayCatalog): PillEditOption[] {
  return catalog.datasets.map((dataset) => {
    return {
      value: dataset.id,
      insert: `"${dataset.id}"`,
      label: dataset.name,
    };
  });
}

function _buildColumnOptions({
  catalog,
  sql,
}: Readonly<{
  catalog: SqlDisplayCatalog;
  sql: string;
}>): PillEditOption[] {
  const scope = computeSqlScope({ sql, catalog });
  const options: PillEditOption[] = catalog.datasets
    .filter((dataset) => {
      return scope.datasetIds.has(dataset.id);
    })
    .flatMap((dataset) => {
      return dataset.columns.map((col) => {
        return {
          value: `${dataset.name}::${col.name}`,
          insert: `"${col.name}"`,
          label: col.name,
          group: dataset.name,
        };
      });
    });

  // Dedupe by `${dataset.name}::${col.name}`, keeping first occurrence.
  const byKey = new Map(
    options.map((option) => {
      return [option.value, option] as const;
    }),
  );
  return Array.from(byKey.values());
}

function _partitionOptions(options: readonly PillEditOption[]): {
  ungrouped: PillEditOption[];
  grouped: Map<string, PillEditOption[]>;
} {
  const ungrouped = options.filter((opt) => {
    return opt.group === undefined;
  });
  const groupNames = Array.from(
    new Set(
      options
        .map((opt) => {
          return opt.group;
        })
        .filter(isDefined),
    ),
  );
  const grouped = new Map<string, PillEditOption[]>(
    groupNames.map((groupName) => {
      return [
        groupName,
        options.filter((opt) => {
          return opt.group === groupName;
        }),
      ];
    }),
  );
  return { ungrouped, grouped };
}

function usePillCombobox({
  pill,
  onClose,
}: Readonly<{
  pill: SqlPillClickInfo | null;
  onClose: () => void;
}>): ReturnType<typeof useCombobox> {
  const combobox = useCombobox({
    onDropdownClose: () => {
      onClose();
    },
  });
  const lastPillStartRef = useRef<number | null>(null);

  useEffect(
    function syncDropdownToActivePill() {
      if (pill === null) {
        combobox.closeDropdown();
        lastPillStartRef.current = null;
        return;
      }
      if (lastPillStartRef.current !== pill.start) {
        combobox.openDropdown();
        lastPillStartRef.current = pill.start;
      }
    },
    [pill, combobox],
  );
  return combobox;
}

function _buildOptionsForPill({
  pill,
  catalog,
  sql,
}: Readonly<{
  pill: SqlPillClickInfo;
  catalog: SqlDisplayCatalog;
  sql: string;
}>): {
  options: PillEditOption[];
  ungrouped: PillEditOption[];
  grouped: Map<string, PillEditOption[]>;
} {
  const options =
    pill.kind === "dataset"
      ? _buildDatasetOptions(catalog)
      : _buildColumnOptions({ catalog, sql });
  return { options, ..._partitionOptions(options) };
}

/**
 * Floating Combobox dropdown anchored to a pill's bounding rect. Shows the
 * list of datasets when a dataset pill is being edited, or the union of
 * in-scope columns (grouped by dataset) when a column pill is being edited.
 * Selecting an option replaces the original token in the SQL document.
 */
export function PillEditPopover(props: Props): JSX.Element | null {
  const { pill, catalog, sql, onClose, onSelect } = props;
  const combobox = usePillCombobox({ pill, onClose });
  if (pill === null) {
    return null;
  }

  const { options, ungrouped, grouped } = _buildOptionsForPill({
    pill,
    catalog,
    sql,
  });
  const { left, bottom: top, width } = pill.anchorRect;

  return (
    <div
      className={css.anchor}
      style={{ left, top, width }}
      data-testid="ava-sql-pill-popover-anchor"
    >
      <Combobox
        store={combobox}
        position="bottom-start"
        width={240}
        withinPortal
        onOptionSubmit={(value) => {
          const option = options.find(propEq("value", value));
          if (option) {
            onSelect({ insert: option.insert });
          }
        }}
      >
        <Combobox.Target>
          <div className={css.target} style={{ width }} />
        </Combobox.Target>
        <Combobox.Dropdown
          data-testid="ava-sql-pill-options"
          className={css.pillEditPopoverDropdown}
        >
          <PillEditPopoverOptions ungrouped={ungrouped} grouped={grouped} />
        </Combobox.Dropdown>
      </Combobox>
    </div>
  );
}
