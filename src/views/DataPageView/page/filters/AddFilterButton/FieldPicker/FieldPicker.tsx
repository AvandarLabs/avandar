import { Trans, useLingui } from "@lingui/react/macro";
import {
  Box,
  Combobox,
  Stack,
  Text,
  TextInput,
  useCombobox,
} from "@mantine/core";
import { useLayoutEffect, useRef, useState } from "react";
import { DataPageFilters } from "$/models/DataPage/filters/DataPageFilters/DataPageFilters";
import { useSetupDatasets } from "@/views/DataPageView/gadgets/GadgetSetup/useSetupDatasets";
import { FieldOption } from "./FieldOption";
import css from "./FieldPicker.module.css";
import { getFieldKey } from "./getFieldKey";
import type { FilterableField } from "$/models/DataPage/filters/DataPageFilters/DataPageFilters";
import type { GadgetSources } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { KeyboardEvent, ReactNode } from "react";

/** Above this many fields, the list gets a search box. */
const FIELDS_WITHOUT_SEARCH = 8;

type Props = {
  /** What the list of fields is for. */
  heading: string;
  data: GadgetDataSource;
  /** Lists a dataset once for each block that reads it. */
  sources: GadgetSources;
  onPick: (field: FilterableField) => void;
};

/** The fields of the page's data, grouped under the data they belong to. */
function usePageFields(sources: GadgetSources) {
  const datasets = useSetupDatasets();
  const used = datasets.filter(({ id }) => {
    return sources.datasetIds.includes(id);
  });
  const fields = DataPageFilters.getFilterableFields({
    datasets: used.map(({ id, columns }) => {
      return {
        datasetId: id,
        uses: sources.datasetIds.filter((datasetId) => {
          return datasetId === id;
        }).length,
        // A list holds several values in one cell, which no filter reads.
        columns: columns.filter(({ detectedDataType }) => {
          return detectedDataType !== "LIST";
        }),
      };
    }),
  });
  const names = new Map<string, string>(
    used.map(({ id, name }) => {
      return [id, name];
    }),
  );
  return { fields, names };
}

/** The first step of adding a filter: which field to filter the page by. */
export function FieldPicker({
  heading,
  data,
  sources,
  onPick,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const [search, setSearch] = useState("");
  const combobox = useCombobox({ opened: true });
  const { fields, names } = usePageFields(sources);
  const searchBox = useRef<HTMLInputElement>(null);
  const hasSearch = fields.length > FIELDS_WITHOUT_SEARCH;
  // The fields can arrive after the list opens. The search box then replaces
  // what had focus, which would leave the keyboard nowhere.
  useLayoutEffect(() => {
    if (hasSearch && document.activeElement === document.body) {
      searchBox.current?.focus({ preventScroll: true });
    }
  }, [hasSearch]);
  const needle = search.toLowerCase();
  const found = fields.filter((field) => {
    return field.label.toLowerCase().includes(needle);
  });
  // Every field offered belongs to one of these datasets, most used first.
  const groups = [...names.keys()]
    .map((datasetId) => {
      return {
        datasetId,
        fields: found.filter(({ target }) => {
          return "datasetId" in target && target.datasetId === datasetId;
        }),
      };
    })
    .filter((group) => {
      return group.fields.length > 0;
    })
    .toSorted((first, second) => {
      return found.indexOf(first.fields[0]!) - found.indexOf(second.fields[0]!);
    });

  const pick = (key: string) => {
    const field = fields.find((candidate) => {
      return getFieldKey(candidate) === key;
    });
    if (field) {
      onPick(field);
    }
  };
  /** Space chooses the field the arrows are on, and otherwise types. */
  const chooseOnSpace = (event: KeyboardEvent) => {
    if (event.key === " " && combobox.getSelectedOptionIndex() >= 0) {
      event.preventDefault();
      combobox.clickSelectedOption();
    }
  };

  return (
    <Combobox store={combobox} onOptionSubmit={pick}>
      <Stack gap="xs">
        <Text size="sm" fw={500}>
          {heading}
        </Text>
        <Combobox.EventsTarget>
          {hasSearch ? (
            <TextInput
              ref={searchBox}
              data-autofocus
              aria-label={t`Search fields`}
              placeholder={t`Search`}
              value={search}
              onChange={(event) => {
                setSearch(event.currentTarget.value);
                combobox.resetSelectedOption();
              }}
              onKeyDown={chooseOnSpace}
            />
          ) : (
            // With no search box, the arrow keys still need somewhere to be.
            <Box
              data-autofocus
              tabIndex={0}
              aria-label={t`Fields`}
              onKeyDown={chooseOnSpace}
            />
          )}
        </Combobox.EventsTarget>
        <Box className={css.fields}>
          <Combobox.Options aria-label={t`Fields`}>
            {groups.map(({ datasetId, fields: group }) => {
              return (
                <Combobox.Group key={datasetId} label={names.get(datasetId)}>
                  {group.map((field) => {
                    return (
                      <FieldOption
                        key={getFieldKey(field)}
                        field={field}
                        data={data}
                      />
                    );
                  })}
                </Combobox.Group>
              );
            })}
          </Combobox.Options>
        </Box>
        {fields.length > 0 && found.length === 0 ? (
          <Text size="sm" c="neutral.7">
            <Trans>No fields found.</Trans>
          </Text>
        ) : null}
      </Stack>
    </Combobox>
  );
}
