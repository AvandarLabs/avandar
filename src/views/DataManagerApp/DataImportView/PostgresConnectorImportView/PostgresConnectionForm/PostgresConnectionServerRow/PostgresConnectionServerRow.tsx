import { useLingui } from "@lingui/react/macro";
import { NumberInput, TextInput } from "@mantine/core";
import css from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresConnectionForm/PostgresConnectionServerRow/PostgresConnectionServerRow.module.css";
import type { PostgresConnectionFormValues } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable.types";

type Props = {
  formValues: PostgresConnectionFormValues;
  onFormValuesChange: (values: PostgresConnectionFormValues) => void;
};

/**
 * Host and port inputs for `PostgresConnectionForm`, collapsing to one column
 * in narrow connector panels.
 */
export function PostgresConnectionServerRow({
  formValues,
  onFormValuesChange,
}: Readonly<Props>): JSX.Element {
  const { t } = useLingui();

  return (
    <div className={css.postgresConnectionServerRow}>
      <TextInput
        label={t`Host`}
        placeholder={t`db.example.org`}
        spellCheck={false}
        autoCapitalize="none"
        autoCorrect="off"
        value={formValues.host}
        onChange={(event) => {
          onFormValuesChange({
            ...formValues,
            host: event.currentTarget.value,
          });
        }}
      />
      <NumberInput
        label={t`Port`}
        hideControls
        min={1}
        max={65535}
        allowDecimal={false}
        allowNegative={false}
        value={formValues.port}
        onChange={(value) => {
          onFormValuesChange({
            ...formValues,
            port: typeof value === "number" ? value : 5432,
          });
        }}
      />
    </div>
  );
}
