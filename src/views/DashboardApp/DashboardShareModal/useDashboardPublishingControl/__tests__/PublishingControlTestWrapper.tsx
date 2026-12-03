import { I18nProvider } from "@lingui/react";
import { i18n } from "@/i18n/i18n";
import type { ReactNode } from "react";

/** Provides Lingui context for `useDashboardPublishingControl` hook tests. */
export function PublishingControlTestWrapper(
  props: Readonly<{ children: ReactNode }>,
): ReactNode {
  return <I18nProvider i18n={i18n}>{props.children}</I18nProvider>;
}
