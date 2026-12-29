import "@mantine/core/styles.css";
import "@/config/Theme/animationPresets.css";
import "./desktop.css";
import { useLingui } from "@lingui/react/macro";
import { DirectionProvider, MantineProvider } from "@mantine/core";
import { useEffect, useMemo } from "react";
import { cssVariablesResolver, Theme } from "@/config/Theme";
import {
  DEFAULT_LOCALE,
  getLocaleDirection,
  isSupportedLocale,
} from "@/i18n/locales";
import { getDesktopStyleNonce } from "./desktopStyleNonce";
import type { ReactNode } from "react";

type Props = {
  children: ReactNode;
};

/**
 * Mounts Mantine's direction and theme providers for the desktop shell,
 * syncing RTL direction with the active Lingui locale and forwarding Tauri's
 * runtime style nonce onto Mantine `<style>` tags.
 *
 * Used by `DesktopRoot` and `DesktopHandshakeRecovery`.
 */
export function DesktopThemeProvider({ children }: Props): ReactNode {
  const { i18n } = useLingui();
  const locale = isSupportedLocale(i18n.locale) ? i18n.locale : DEFAULT_LOCALE;
  const direction = getLocaleDirection(locale);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.dir = direction;
      document.documentElement.lang = locale;
    }
  }, [direction, locale]);

  const styleNonce = getDesktopStyleNonce();
  const getStyleNonce = useMemo(() => {
    if (!styleNonce) {
      return undefined;
    }
    return (): string => {
      return styleNonce;
    };
  }, [styleNonce]);

  return (
    <DirectionProvider
      key={direction}
      initialDirection={direction}
      detectDirection={false}
    >
      <MantineProvider
        theme={Theme}
        cssVariablesResolver={cssVariablesResolver}
        getStyleNonce={getStyleNonce}
      >
        {children}
      </MantineProvider>
    </DirectionProvider>
  );
}
