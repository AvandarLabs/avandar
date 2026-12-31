import { useLingui } from "@lingui/react/macro";
import { Box, Combobox } from "@mantine/core";
import { FieldOption } from "./FieldOption";
import css from "./FieldOptions.module.css";
import { getFieldKey } from "./getFieldKey";
import type { DataPageFilters } from "@/models/DataPage/filters/DataPageFilters/DataPageFilters";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";
import type { ReactNode } from "react";

type Props = {
  /** The fields to list, the most used data's first. */
  fields: readonly DataPageFilters.Field[];

  /** The name of each dataset, in the order its group is made. */
  names: ReadonlyMap<string, string>;
  data: GadgetDataSource;
};

/** Fields to pick from, grouped under the data they belong to. */
export function FieldOptions({
  fields,
  names,
  data,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  // Every field offered belongs to one of these datasets, most used first.
  const groups = [...names.keys()]
    .map((datasetId) => {
      return {
        datasetId,
        fields: fields.filter(({ target }) => {
          return "datasetId" in target && target.datasetId === datasetId;
        }),
      };
    })
    .filter((group) => {
      return group.fields.length > 0;
    })
    .toSorted((first, second) => {
      return (
        fields.indexOf(first.fields[0]!) - fields.indexOf(second.fields[0]!)
      );
    });
  return (
    <Box className={css.fieldOptions}>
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
  );
}
