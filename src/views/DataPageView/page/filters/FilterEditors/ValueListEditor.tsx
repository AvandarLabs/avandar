import { Combobox, Stack, useCombobox } from "@mantine/core";
import { useLayoutEffect, useRef } from "react";
import { useValueList } from "./useValueList";
import { ValueListNotes } from "./ValueListNotes";
import { ValueOptions } from "./ValueOptions";
import { ValueSearchInput } from "./ValueSearchInput";
import { ValuesLoadError } from "./ValuesLoadError";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { ReactNode } from "react";

type Props = {
  filter: Extract<
    DataPageDocument.Filter,
    { mode: "select_single" | "select_multi" }
  >;
  test: FilterTest | undefined;
  data: GadgetDataSource;
  onChoose: (test: FilterTest | undefined) => void;
};

/** What a filter that takes several values keeps once one is pressed. */
function _toggleValue({
  chosen,
  value,
}: {
  chosen: readonly string[];
  value: string;
}): FilterTest | undefined {
  const nextValues = chosen.includes(value)
    ? chosen.filter((item) => {
        return item !== value;
      })
    : [...chosen, value];
  return nextValues.length > 0 ? { in: nextValues } : undefined;
}

/**
 * Gives `ValueListEditor` a combobox that keeps its keyboard mark on the same
 * value as the visible rows change.
 */
function useValueListCombobox(
  listed: readonly string[],
): ReturnType<typeof useCombobox> {
  const combobox = useCombobox({ opened: true });
  // The library keeps the mark as a row number, and its own reading of it waits
  // for a timer: a key pressed before then would choose by the old number.
  useLayoutEffect(
    function keepMarkOnItsValue() {
      const row = `#${combobox.getListId()} [data-combobox-option]`;
      const rows = [...document.querySelectorAll(row)];
      const marked = document.querySelector(`${row}[data-combobox-selected]`);
      combobox.updateSelectedOptionIndex(marked ? rows.indexOf(marked) : -1);
    },
    [combobox, listed],
  );
  return combobox;
}

/** A searchable list of values, to choose one or several of. */
export function ValueListEditor({
  filter,
  test,
  data,
  onChoose,
}: Readonly<Props>): ReactNode {
  const { label, mode } = filter;
  const chosen = test && "in" in test ? test.in : [];
  const list = useValueList({ filter, data, chosen });
  const searchInput = useRef<HTMLInputElement>(null);
  const combobox = useValueListCombobox(list.listed);
  const isMulti = mode === "select_multi";
  const choose = (value: string) => {
    onChoose(isMulti ? _toggleValue({ chosen, value }) : { in: [value] });
  };

  return (
    <Combobox store={combobox} onOptionSubmit={choose}>
      <Stack gap="xs">
        <ValueSearchInput
          ref={searchInput}
          label={label}
          search={list.search}
          onSearch={list.setSearch}
          combobox={combobox}
        />
        {list.hasFailed ? (
          <ValuesLoadError
            label={label}
            onRetry={() => {
              // The button goes away as the values load again.
              searchInput.current?.focus();
              list.retry();
            }}
          />
        ) : null}
        <ValueOptions
          label={label}
          values={list.listed}
          chosen={chosen}
          isMulti={isMulti}
        />
        <ValueListNotes {...list} />
      </Stack>
    </Combobox>
  );
}
