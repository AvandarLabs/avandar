import { Trans } from "@lingui/react/macro";
import { Group, Radio, Text } from "@mantine/core";
import { LOCALE_META } from "@/i18n/locales";
import type { SupportedLocale } from "@/i18n/locales";
import type { ReactNode } from "react";

type Props = {
  code: SupportedLocale;
};

/** Single radio option row for a supported workspace locale. */
export function WorkspaceLanguageOption({ code }: Props): ReactNode {
  const meta = LOCALE_META[code];
  return (
    <Radio
      value={code}
      label={
        <Group gap="xs" wrap="nowrap">
          <Text fw={500}>{meta.label}</Text>
          <Text c="dimmed" size="sm">
            ({meta.englishName})
          </Text>
          {meta.direction === "rtl" ? (
            <Text c="dimmed" size="xs">
              <Trans>RTL</Trans>
            </Text>
          ) : null}
        </Group>
      }
    />
  );
}
