import { AvandarI18nProvider } from "@/i18n/AvandarI18nProvider";
import { DesktopThemeProvider } from "./DesktopThemeProvider";
import type { ReactNode } from "react";

type Props = {
  children: ReactNode;
};

/**
 * Persistent provider frame for the desktop window root, keeping Lingui and
 * Mantine theme state mounted across handshake recovery retries and boot
 * transitions so active locale and RTL direction stay intact.
 *
 * Rendered by `startDesktop` around either `DesktopStart` or
 * `DesktopHandshakeRecovery`.
 */
export function DesktopAppFrame({ children }: Props): ReactNode {
  return (
    <AvandarI18nProvider>
      <DesktopThemeProvider>{children}</DesktopThemeProvider>
    </AvandarI18nProvider>
  );
}
