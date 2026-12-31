import { useLingui } from "@lingui/react/macro";
import {
  Box,
  Combobox,
  Group,
  ScrollArea,
  Stack,
  Text,
  TextInput,
  useCombobox,
} from "@mantine/core";
import { useState } from "react";
import { uuid } from "$/lib/uuid";
import { DataPageFilters } from "$/models/DataPage/filters/DataPageFilters/DataPageFilters";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import { useSetupDatasets } from "@/views/DataPageView/gadgets/GadgetSetup/useSetupDatasets";
import { useFieldValues } from "@/views/DataPageView/page/filters/useFieldValues/useFieldValues";
import { Logger } from "@/utils/Logger";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterableField } from "$/models/DataPage/filters/DataPageFilters/DataPageFilters";
import type { GadgetSources } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { ReactNode } from "react";

/** Above this many fields, the list gets a search box. */
const FIELDS_WITHOUT_SEARCH = 8;

/** A text field with more values than this is searched by text. */
const MOST_LISTED_VALUES = 500;

type Props = {
  data: GadgetDataSource;
  /** Lists a dataset once for each block that reads it. */
  sources: GadgetSources;
  onPick: (filter: DataPageDocument.Filter) => void;
};

function _getKey(field: Readonly<FilterableField>): string {
  return JSON.stringify(field.target);
}

/** The fields of the page's data, grouped under the data they belong to. */
function _usePageFields(sources: GadgetSources) {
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

/** One field, with a few of its values to recognize it by. */
function _FieldOption({
  field,
  data,
}: Readonly<{ field: FilterableField; data: GadgetDataSource }>): ReactNode {
  const { values } = useFieldValues({
    data,
    targets: [field.target],
    limit: 3,
  });
  return (
    <Combobox.Option value={_getKey(field)}>
      <Group gap="xs" wrap="nowrap">
        <Text span inherit dir="auto">
          {field.label}
        </Text>
        <Text span inherit truncate c="neutral.7" dir="auto">
          {values.join(", ")}
        </Text>
      </Group>
    </Combobox.Option>
  );
}

/**
 * How many different values a text field has, as far as choosing its kind of
 * filter needs. Undefined for other fields and when it cannot be read.
 */
async function _countValues({
  field,
  data,
}: Readonly<{
  field: FilterableField;
  data: GadgetDataSource;
}>): Promise<number | undefined> {
  if (!AvaDataType.isText(field.dataType)) {
    return undefined;
  }
  try {
    const { values, hasMore } = await data.getFieldValues({
      targets: [field.target],
      limit: MOST_LISTED_VALUES,
    });
    return hasMore ? MOST_LISTED_VALUES + 1 : values.length;
  } catch (error) {
    // The list of values then says it could not load, and offers a retry.
    Logger.error(error, { devMsg: "Counting a field's values failed" });
    return undefined;
  }
}

/** The first step of adding a filter: which field to filter the page by. */
export function FieldPicker({
  data,
  sources,
  onPick,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const [search, setSearch] = useState("");
  const combobox = useCombobox({ opened: true });
  const { fields, names } = _usePageFields(sources);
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

  const pick = async (key: string) => {
    const field = fields.find((candidate) => {
      return _getKey(candidate) === key;
    });
    if (field) {
      const distinctCount = await _countValues({ field, data });
      onPick(
        DataPageFilters.makeForField({ id: uuid(), field, distinctCount }),
      );
    }
  };

  return (
    <Combobox
      store={combobox}
      onOptionSubmit={(key) => {
        void pick(key);
      }}
    >
      <Stack gap="xs">
        <Text size="sm" fw={500}>
          {t`Filter this page by`}
        </Text>
        <Combobox.EventsTarget>
          {fields.length > FIELDS_WITHOUT_SEARCH ? (
            <TextInput
              data-autofocus
              aria-label={t`Search fields`}
              placeholder={t`Search`}
              value={search}
              onChange={(event) => {
                setSearch(event.currentTarget.value);
                combobox.resetSelectedOption();
              }}
            />
          ) : (
            // With no search box, the arrow keys still need somewhere to be.
            <Box data-autofocus tabIndex={0} aria-label={t`Fields`} />
          )}
        </Combobox.EventsTarget>
        <ScrollArea.Autosize mah={280} type="auto">
          <Combobox.Options aria-label={t`Fields`}>
            {groups.map(({ datasetId, fields: group }) => {
              return (
                <Combobox.Group key={datasetId} label={names.get(datasetId)}>
                  {group.map((field) => {
                    return (
                      <_FieldOption
                        key={_getKey(field)}
                        field={field}
                        data={data}
                      />
                    );
                  })}
                </Combobox.Group>
              );
            })}
          </Combobox.Options>
        </ScrollArea.Autosize>
      </Stack>
    </Combobox>
  );
}
