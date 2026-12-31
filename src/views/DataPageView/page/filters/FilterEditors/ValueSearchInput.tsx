import { useLingui } from "@lingui/react/macro";
import { Combobox, TextInput } from "@mantine/core";
import { makeSpaceChooser } from "@/views/DataPageView/page/filters/makeSpaceChooser";
import type { ComboboxStore } from "@mantine/core";
import type { ReactNode, Ref } from "react";

type Props = {
  ref: Ref<HTMLInputElement>;
  label: string;
  search: string;
  onSearch: (search: string) => void;
  combobox: ComboboxStore;
};

/** The box that searches a filter's values, and moves through them. */
export function ValueSearchInput({
  ref,
  label,
  search,
  onSearch,
  combobox,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <Combobox.EventsTarget>
      <TextInput
        ref={ref}
        data-autofocus
        aria-label={t`Search ${label}`}
        placeholder={t`Search`}
        value={search}
        onChange={(event) => {
          onSearch(event.currentTarget.value);
          combobox.resetSelectedOption();
        }}
        onKeyDown={makeSpaceChooser(combobox)}
      />
    </Combobox.EventsTarget>
  );
}
