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
import { getDesktopStyleNonce } from "./getDesktopStyleNonce";
import type { ReactNode } from "react";

type Props = {
  children: ReactNode;
};

/**
 * Mounts Mantine's direction and theme providers for the desktop shell,
 * syncing RTL direction with the active Lingui locale and forwarding Tauri's
 * runtime style nonce onto Mantine `<style>` tags.
 *
 * Rendered by `DesktopAppFrame`.
 */
export function DesktopThemeProvider({ children }: Props): ReactNode {
  const { i18n } = useLingui();
  const locale = isSupportedLocale(i18n.locale) ? i18n.locale : DEFAULT_LOCALE;
  const direction = getLocaleDirection(locale);

  useEffect(
    function syncDocumentLocaleAndDirection() {
      if (typeof document !== "undefined") {
        document.documentElement.dir = direction;
        document.documentElement.lang = locale;
      }
    },
    [direction, locale],
  );

  const styleNonce = getDesktopStyleNonce();
  const getStyleNonce = useMemo(() => {
    return styleNonce
      ? (): string => {
          return styleNonce;
        }
      : undefined;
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
