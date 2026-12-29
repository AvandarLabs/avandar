import { Group, Table, UnstyledButton } from "@mantine/core";
import { IconArrowDown, IconArrowUp } from "@tabler/icons-react";
import type {
  MapLayerFeatureListColumn,
  MapLayerFeatureListSort,
} from "@/clients/maps/MapLayerFeatureList/MapLayerFeatureList.types";
import type { ReactNode } from "react";

type Props = {
  column: MapLayerFeatureListColumn;
  sort: MapLayerFeatureListSort | undefined;
  onSort: (key: string) => void;
};

function _getAriaSort({
  sort,
  key,
}: Readonly<{
  sort: MapLayerFeatureListSort | undefined;
  key: string;
}>): "ascending" | "descending" | "none" {
  if (sort?.key !== key) {
    return "none";
  }
  return sort.direction === "asc" ? "ascending" : "descending";
}

/** One column header that sorts the table by its column when pressed. */
export function FeatureListSortHeader({
  column,
  sort,
  onSort,
}: Readonly<Props>): ReactNode {
  const ariaSort = _getAriaSort({ sort, key: column.key });
  const SortIcon = ariaSort === "descending" ? IconArrowDown : IconArrowUp;
  return (
    <Table.Th aria-sort={ariaSort}>
      <UnstyledButton
        fz="sm"
        fw={600}
        onClick={() => {
          onSort(column.key);
        }}
      >
        <Group gap={4} wrap="nowrap">
          {column.label}
          {ariaSort === "none" ? null : <SortIcon size={12} aria-hidden />}
        </Group>
      </UnstyledButton>
    </Table.Th>
  );
}
