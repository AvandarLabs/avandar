import { I18nProvider } from "@lingui/react";
import { i18n } from "@/i18n/i18n";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { ReactNode } from "react";

export type SlugVerdict = { isValid: true } | { isValid: false; reason: "taken" };

export type SlugValidationVariables = {
  slug: string;
  dashboardId: string;
  visibility: Dashboard.Visibility;
};

export function createTestDashboard(
  visibility: Dashboard.Visibility,
  options: Readonly<{ isRestricted?: boolean }> = {},
): Dashboard.T {
  return {
    id: "11111111-2222-4333-8444-555555555555",
    workspaceId: "ws-1",
    name: "Q3 Revenue",
    slug: undefined,
    visibility,
    isPublic: visibility === "public",
    isRestricted: options.isRestricted ?? false,
    config: { content: [], root: {}, zones: {} },
  } as unknown as Dashboard.T;
}

export function PublishingControlTestWrapper(
  props: Readonly<{ children: ReactNode }>,
): ReactNode {
  return <I18nProvider i18n={i18n}>{props.children}</I18nProvider>;
}
