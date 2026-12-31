import { Group } from "@mantine/core";
import { useRef, useState } from "react";
import { focusBlock } from "./focusBlock";
import { OwnFilterChip } from "./OwnFilterChip";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";
import type { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { ReactNode } from "react";

type Props = {
  filters: readonly DataPageDocument.Filter[];
  choices: FilterChoices;
  /** What the chips read, where that is not yet what is chosen. */
  saidChoices?: FilterChoices;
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

/** Which of a block's chips is open: one just added opens at once. */
function useOpenChip({
  addedFilterId,
  onAddedClose,
}: Pick<Props, "addedFilterId" | "onAddedClose">) {
  const [chosenOpenId, setOpenId] = useState<string>();
  return {
    openId: chosenOpenId ?? addedFilterId,
    setChipOpen: ({
      filterId,
      isOpen,
    }: {
      filterId: string;
      isOpen: boolean;
    }) => {
      if (addedFilterId !== undefined) {
        onAddedClose?.();
      }
      setOpenId((current) => {
        const closed = current === filterId ? undefined : current;
        return isOpen ? filterId : closed;
      });
    },
    closeChips: () => {
      setOpenId(undefined);
      onAddedClose?.();
    },
  };
}

/** A block's own filters, as small chips that change only that block. */
export function OwnFilterChips({
  filters,
  choices,
  saidChoices = choices,
  data,
  addedFilterId,
  onAddedClose,
  onChoose,
  editing,
}: Readonly<Props>): ReactNode {
  const open = useOpenChip({ addedFilterId, onAddedClose });
  const chips = useRef<HTMLDivElement>(null);
  const remove = (filterId: string) => {
    // The chip that was pressed goes away with its filter.
    if (chips.current) {
      focusBlock(chips.current);
    }
    open.closeChips();
    editing?.onRemove(filterId);
  };
  return (
    <Group ref={chips} gap={8}>
      {filters.map((filter) => {
        return (
          <OwnFilterChip
            key={filter.id}
            filter={filter}
            test={choices[filter.id]}
            saidTest={saidChoices[filter.id]}
            data={data}
            isOpen={open.openId === filter.id}
            onOpenChange={(isOpen) => {
              open.setChipOpen({ filterId: filter.id, isOpen });
            }}
            onChoose={onChoose}
            editing={
              editing && { onChange: editing.onChange, onRemove: remove }
            }
          />
        );
      })}
    </Group>
  );
}
