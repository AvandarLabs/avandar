import { Trans } from "@lingui/react/macro";
import { Group, Stack, Text, Title } from "@mantine/core";
import css from "./DesktopShellLayout.module.css";
import type { ReactNode } from "react";

type Props = {
  lead?: ReactNode;
  overlay?: ReactNode;
  isInert?: boolean;
  children: ReactNode;
};

/**
 * Shared desktop window shell with macOS overlay drag region, raised slate
 * surface, optional modal overlay sibling outside `<main>`, and Avandar Desktop
 * header.
 *
 * Rendered by `DesktopStart` and `DesktopHandshakeRecovery`.
 */
export function DesktopShellLayout({
  lead,
  overlay,
  isInert = false,
  children,
}: Props): ReactNode {
  return (
    <div className={css.desktopShell}>
      <div className={css.desktopShellDragRegion} data-tauri-drag-region="" />
      <main
        className={css.desktopShellSlate}
        inert={isInert ? true : undefined}
        aria-hidden={isInert ? true : undefined}
      >
        <Stack className={css.desktopShellContent} gap="lg">
          <Stack gap="xs">
            <Group gap="sm" align="center">
              <img
                className={css.desktopShellBrandMark}
                src="/logo.png"
                alt=""
              />
              <Title
                order={1}
                size="1.625rem"
                fw={650}
                className={css.desktopShellHeading}
              >
                <Trans>Avandar Desktop</Trans>
              </Title>
            </Group>
            {lead ? (
              <Text c="dimmed" className={css.desktopShellLead}>
                {lead}
              </Text>
            ) : null}
          </Stack>
          {children}
        </Stack>
      </main>
      {overlay ? overlay : null}
    </div>
  );
}
