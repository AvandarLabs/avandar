import { Group } from "@mantine/core";
import { useState } from "react";
import { FilterChip } from "@/views/DataPageView/page/filters/FilterBar/FilterChip";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";
import type { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { ReactNode } from "react";

type Props = {
  filters: readonly DataPageDocument.Filter[];
  choices: FilterChoices;
  data: GadgetDataSource;
  /** Absent on a page that cannot be edited: the chips only say what is. */
  onChoose?: (filterId: string, test: FilterTest | undefined) => void;
  /** Author only. */
  editing?: {
    onChange: (filter: DataPageDocument.Filter) => void;
    onRemove: (filterId: string) => void;
  };
};

/** A block's own filters, as small chips that change only that block. */
export function OwnFilterChips({
  filters,
  choices,
  data,
  onChoose,
  editing,
}: Readonly<Props>): ReactNode {
  const [openId, setOpenId] = useState<string>();
  return (
    <Group gap={8}>
      {filters.map((filter) => {
        return (
          <FilterChip
            key={filter.id}
            isCompact
            filter={filter}
            test={choices[filter.id]}
            data={data}
            isOpen={openId === filter.id}
            onOpenChange={(isOpen) => {
              setOpenId((current) => {
                return isOpen
                  ? filter.id
                  : current === filter.id
                    ? undefined
                    : current;
              });
            }}
            onChoose={
              onChoose &&
              ((test) => {
                onChoose(filter.id, test);
              })
            }
            editing={
              editing && {
                onChange: editing.onChange,
                onRemove: () => {
                  setOpenId(undefined);
                  editing.onRemove(filter.id);
                },
              }
            }
          />
        );
      })}
    </Group>
  );
}
