import { useLingui } from "@lingui/react/macro";
import { Box, Combobox, TextInput } from "@mantine/core";
import { useLayoutEffect, useRef } from "react";
import { makeSpaceChooser } from "@/views/DataPageView/page/filters/makeSpaceChooser";
import type { ComboboxStore } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  /** False for a list so short that it gets no search box. */
  hasSearch: boolean;
  search: string;
  onSearch: (search: string) => void;
  combobox: ComboboxStore;
};

/** Where the keyboard is while a field is being picked. */
export function FieldSearchInput({
  hasSearch,
  search,
  onSearch,
  combobox,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const searchBox = useRef<HTMLInputElement>(null);
  // The fields can arrive after the list opens. The search box then replaces
  // what had focus, which would leave the keyboard nowhere.
  useLayoutEffect(() => {
    if (hasSearch && document.activeElement === document.body) {
      searchBox.current?.focus({ preventScroll: true });
    }
  }, [hasSearch]);
  return (
    <Combobox.EventsTarget>
      {hasSearch ? (
        <TextInput
          ref={searchBox}
          data-autofocus
          aria-label={t`Search fields`}
          placeholder={t`Search`}
          value={search}
          onChange={(event) => {
            onSearch(event.currentTarget.value);
            combobox.resetSelectedOption();
          }}
          onKeyDown={makeSpaceChooser(combobox)}
        />
      ) : (
        // With no search box, the arrow keys still need somewhere to be.
        <Box
          data-autofocus
          tabIndex={0}
          aria-label={t`Fields`}
          onKeyDown={makeSpaceChooser(combobox)}
        />
      )}
    </Combobox.EventsTarget>
  );
}
