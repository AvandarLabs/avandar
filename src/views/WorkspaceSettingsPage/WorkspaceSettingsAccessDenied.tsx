import { Trans, useLingui } from "@lingui/react/macro";
import { Container, Text, Title } from "@mantine/core";
import { AppSlate } from "@/components/layouts/AppSlate/AppSlate";
import type { ReactNode } from "react";

/** Shown when a non-admin user navigates to workspace settings. */
export function WorkspaceSettingsAccessDenied(): ReactNode {
  const { t } = useLingui();
  return (
    <AppSlate title={t`Settings`}>
      <Container py="xxxl" size="xl">
        <Title order={3}>
          <Trans>Access denied</Trans>
        </Title>
        <Text mt="md" c="dimmed">
          <Trans>
            Only workspace settings administrators can open workspace settings.
          </Trans>
        </Text>
      </Container>
    </AppSlate>
  );
}
