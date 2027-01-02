import { Trans } from "@lingui/react/macro";
import { Card, Radio, Stack, Text, Title } from "@mantine/core";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { isSupportedLocale, SUPPORTED_LOCALES } from "@/i18n/locales";
import { useWorkspaceLanguage } from "@/i18n/useLanguagePreference";
import { WorkspaceLanguageOption } from "./WorkspaceLanguageOption/WorkspaceLanguageOption";
import type { SupportedLocale } from "@/i18n/locales";

/**
 * Workspace-scoped language picker. The selection is persisted per workspace
 * in `localStorage` and applied immediately via the surrounding
 * `WorkspaceI18nProvider`.
 */
export function WorkspaceLanguageTab(): JSX.Element {
  const workspace = useCurrentWorkspace();
  const { locale, setLocale } = useWorkspaceLanguage(workspace.id);

  return (
    <Stack gap="lg">
      <div>
        <Title order={4}>
          <Trans>Language</Trans>
        </Title>
        <Text c="dimmed" mt={4}>
          <Trans>
            Choose the language used across this workspace. Right-to-left
            languages flip the layout automatically.
          </Trans>
        </Text>
      </div>

      <Card withBorder padding="md">
        <Radio.Group
          name="workspace-language"
          value={locale}
          onChange={(value) => {
            if (isSupportedLocale(value)) {
              setLocale(value as SupportedLocale);
            }
          }}
        >
          <Stack gap="sm">
            {SUPPORTED_LOCALES.map((code) => {
              return <WorkspaceLanguageOption key={code} code={code} />;
            })}
          </Stack>
        </Radio.Group>
      </Card>
    </Stack>
  );
}
