import { useLingui } from "@lingui/react/macro";
import { Group, NumberInput, TextInput } from "@mantine/core";
import { PostgresSslModeSelect } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresSslModeSelect";
import type { PostgresConnectionFormValues } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable";
import type { ReactNode } from "react";

type Props = {
  formValues: PostgresConnectionFormValues;
  onFormValuesChange: (values: PostgresConnectionFormValues) => void;
};

/** Label, host, port, and SSL mode inputs for a Postgres connection. */
export function PostgresConnectionEndpointFields({
  formValues,
  onFormValuesChange,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const patchField = (patch: Partial<PostgresConnectionFormValues>): void => {
    onFormValuesChange({ ...formValues, ...patch });
  };

  return (
    <>
      <TextInput
        label={t`Label`}
        placeholder={t`Prod reporting replica`}
        value={formValues.name}
        onChange={(event) => {
          patchField({ name: event.currentTarget.value });
        }}
      />
      <TextInput
        label={t`Host`}
        value={formValues.host}
        onChange={(event) => {
          patchField({ host: event.currentTarget.value });
        }}
      />
      <Group grow>
        <NumberInput
          label={t`Port`}
          value={formValues.port}
          onChange={(value) => {
            patchField({ port: typeof value === "number" ? value : 5432 });
          }}
        />
        <PostgresSslModeSelect
          sslMode={formValues.sslMode}
          onChange={(sslMode) => {
            patchField({ sslMode });
          }}
        />
      </Group>
    </>
  );
}
