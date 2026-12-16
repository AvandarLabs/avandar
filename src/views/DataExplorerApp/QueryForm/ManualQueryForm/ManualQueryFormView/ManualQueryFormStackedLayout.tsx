import { useLingui } from "@lingui/react/macro";
import { Fieldset, Stack } from "@mantine/core";
import classes from "../ManualQueryForm.module.css";
import type { ReactNode } from "react";

type Props = {
  hasQueryColumns: boolean;
  overwriteAlert: ReactNode;
  sourceFields: ReactNode;
  aggregationFields: ReactNode;
  filterFields: ReactNode;
  sortFields: ReactNode;
  limitFields: ReactNode;
};

/** Stacked fieldset layout for the manual query form inside narrow drawers. */
export function ManualQueryFormStackedLayout({
  hasQueryColumns,
  overwriteAlert,
  sourceFields,
  aggregationFields,
  filterFields,
  sortFields,
  limitFields,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <div>
      <Stack px="sm">
        {overwriteAlert}
        {sourceFields}
        {hasQueryColumns ? (
          <Fieldset
            legend={t`Aggregations`}
            className={classes.fieldsetTranslucent}
          >
            {aggregationFields}
          </Fieldset>
        ) : null}
        <Fieldset
          legend={t`Filters (Where)`}
          className={classes.fieldsetTranslucent}
        >
          {filterFields}
        </Fieldset>
        <Fieldset legend={t`Sort by`} className={classes.fieldsetTranslucent}>
          {sortFields}
        </Fieldset>
        <Fieldset
          legend={t`Result size`}
          className={classes.fieldsetTranslucent}
        >
          {limitFields}
        </Fieldset>
      </Stack>
    </div>
  );
}
