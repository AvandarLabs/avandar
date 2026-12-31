import { useLingui } from "@lingui/react/macro";
import {
  Button,
  CheckIcon,
  Checkbox,
  Combobox,
  Group,
  Loader,
  Radio,
  ScrollArea,
  Stack,
  Text,
  TextInput,
  useCombobox,
} from "@mantine/core";
import { useState } from "react";
import { useFieldValues } from "@/views/DataPageView/page/filters/useFieldValues/useFieldValues";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { ReactNode } from "react";

/** How many values are listed before a search is needed to find more. */
const ROW_LIMIT = 100;

type Props = {
  filter: Extract<
    DataPageDocument.Filter,
    { mode: "select_single" | "select_multi" }
  >;
  test: FilterTest | undefined;
  data: GadgetDataSource;
  onChoose: (test: FilterTest | undefined) => void;
};

/**
 * The values to list: the only ones the filter offers when it names some,
 * and otherwise those of its data.
 */
function _useOfferedValues({
  filter,
  data,
  search,
}: Pick<Props, "filter" | "data"> & { search: string }) {
  const isListed = filter.options.length > 0;
  const found = useFieldValues({
    data,
    targets: isListed ? [] : filter.targets,
    search: search || undefined,
    limit: ROW_LIMIT,
  });
  if (!isListed) {
    return found;
  }
  const needle = search.toLowerCase();
  const matches = filter.options.filter((value) => {
    return value !== "" && value.toLowerCase().includes(needle);
  });
  return {
    values: matches.slice(0, ROW_LIMIT),
    hasMore: matches.length > ROW_LIMIT,
    isLoading: false,
    hasFailed: false,
    retry: found.retry,
  };
}

/** A searchable list of values, to choose one or several of. */
export function ValueListEditor({
  filter,
  test,
  data,
  onChoose,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { label, mode } = filter;
  const chosen = test && "in" in test ? test.in : [];
  // Those chosen before the list opened stay on top, so no row moves while
  // someone is choosing.
  const [chosenBefore] = useState(chosen);
  const [search, setSearch] = useState("");
  const combobox = useCombobox({ opened: true });
  const { values, hasMore, isLoading, hasFailed, retry } = _useOfferedValues({
    filter,
    data,
    search,
  });
  const needle = search.toLowerCase();
  const pinned = chosenBefore.filter((value) => {
    return value.toLowerCase().includes(needle);
  });
  const listed = [...new Set([...pinned, ...values])].filter(Boolean);
  const isMulti = mode === "select_multi";
  const Indicator = isMulti ? Checkbox.Indicator : Radio.Indicator;

  const choose = (value: string) => {
    if (!isMulti) {
      onChoose({ in: [value] });
      return;
    }
    const next = chosen.includes(value)
      ? chosen.filter((item) => {
          return item !== value;
        })
      : [...chosen, value];
    onChoose(next.length > 0 ? { in: next } : undefined);
  };

  return (
    <Combobox store={combobox} onOptionSubmit={choose}>
      <Stack gap="xs">
        <Combobox.EventsTarget>
          <TextInput
            data-autofocus
            aria-label={t`Search ${label}`}
            placeholder={t`Search`}
            value={search}
            onChange={(event) => {
              setSearch(event.currentTarget.value);
              combobox.resetSelectedOption();
            }}
            onKeyDown={(event) => {
              // Space types until the arrows have moved to a value.
              if (
                event.key === " " &&
                combobox.getSelectedOptionIndex() >= 0
              ) {
                event.preventDefault();
                combobox.clickSelectedOption();
              }
            }}
          />
        </Combobox.EventsTarget>
        {hasFailed ? (
          <Stack gap="xs" align="flex-start" role="alert">
            <Text size="sm">
              {t`The values of ${label} could not load. Check your internet connection, then try again.`}
            </Text>
            <Button variant="default" size="compact-sm" onClick={retry}>
              {t`Try again`}
            </Button>
          </Stack>
        ) : null}
        <ScrollArea.Autosize mah={240} type="auto">
          <Combobox.Options
            aria-label={label}
            aria-multiselectable={isMulti || undefined}
          >
            {listed.map((value) => {
              const isChosen = chosen.includes(value);
              return (
                <Combobox.Option
                  key={value}
                  value={value}
                  active={isChosen}
                  aria-selected={isChosen}
                >
                  <Group gap="xs" wrap="nowrap">
                    <Indicator
                      size="xs"
                      checked={isChosen}
                      icon={isMulti ? CheckIcon : undefined}
                      aria-hidden
                      tabIndex={-1}
                    />
                    <Text span inherit dir="auto">
                      {value}
                    </Text>
                  </Group>
                </Combobox.Option>
              );
            })}
          </Combobox.Options>
        </ScrollArea.Autosize>
        {isLoading ? <Loader size="xs" aria-label={t`Loading`} /> : null}
        {!isLoading && !hasFailed && listed.length === 0 ? (
          <Text size="sm" c="neutral.7">
            {t`No values found.`}
          </Text>
        ) : null}
        {hasMore ? (
          <Text size="xs" c="neutral.7">
            {t`Type to find more`}
          </Text>
        ) : null}
      </Stack>
    </Combobox>
  );
}
