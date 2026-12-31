import { Group } from "@mantine/core";
import { useRef, useState } from "react";
import { FilterChip } from "@/views/DataPageView/page/filters/FilterBar/FilterChip";
import { focusBlock } from "./focusBlock";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";
import type { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { ReactNode } from "react";

type Props = {
  filters: readonly DataPageDocument.Filter[];
  choices: FilterChoices;
  data: GadgetDataSource;
  /** A filter just added to the block, whose chip opens at once. */
  addedFilterId?: string;
  /** Called once the added chip is closed, or another one is opened. */
  onAddedClose?: () => void;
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
  addedFilterId,
  onAddedClose,
  onChoose,
  editing,
}: Readonly<Props>): ReactNode {
  const [chosenOpenId, setOpenId] = useState<string>();
  const openId = chosenOpenId ?? addedFilterId;
  const chips = useRef<HTMLDivElement>(null);
  return (
    <Group ref={chips} gap={8}>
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
              if (addedFilterId !== undefined) {
                onAddedClose?.();
              }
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
                  // The chip that was pressed goes away with its filter.
                  if (chips.current) {
                    focusBlock(chips.current);
                  }
                  setOpenId(undefined);
                  onAddedClose?.();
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
