import { useLingui } from "@lingui/react/macro";
import { Select } from "@mantine/core";
import type { PostgresDatabaseConnection } from "$/models/connections/PostgresDatabaseConnection/PostgresDatabaseConnection";
import type { ReactNode } from "react";

const SSL_MODES = [
  "require",
  "disable",
] as const satisfies readonly PostgresDatabaseConnection.SslMode[];

type Props = {
  sslMode: PostgresDatabaseConnection.SslMode;
  onChange: (sslMode: PostgresDatabaseConnection.SslMode) => void;
};

/** SSL mode selector for a Postgres connection form. */
export function PostgresSslModeSelect({ sslMode, onChange }: Props): ReactNode {
  const { t } = useLingui();
  const sslModeOptions = SSL_MODES.map((mode) => {
    return { value: mode, label: mode === "require" ? t`Require` : t`Disable` };
  });

  return (
    <Select
      label={t`SSL mode`}
      data={sslModeOptions}
      value={sslMode}
      onChange={(value) => {
        const sslModes: readonly string[] = SSL_MODES;
        if (value !== null && sslModes.includes(value)) {
          onChange(value as PostgresDatabaseConnection.SslMode);
        }
      }}
    />
  );
}
