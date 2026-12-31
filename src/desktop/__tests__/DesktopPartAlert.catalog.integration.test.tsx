import { setupI18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { messages as english } from "@/i18n/locales/en/messages";
import { messages as spanish } from "@/i18n/locales/es/messages";
import { DesktopPartAlert } from "../DesktopPartAlert";
import type { Part } from "$/platform/ipc/contracts/HostContracts";

const PARTS: readonly Part[] = ["session", "database", "query"];

afterEach(cleanup);

it.each([
  {
    locale: "en",
    catalog: english,
    headings: [
      "Account session status is unconfirmed",
      "Local storage status is unconfirmed",
      "Local query status is unconfirmed",
    ],
    actionLabel: "Check status",
  },
  {
    locale: "es",
    catalog: spanish,
    headings: [
      "No se ha confirmado el estado de la sesión",
      "No se ha confirmado el estado del almacenamiento local",
      "No se ha confirmado el estado de las consultas locales",
    ],
    actionLabel: "Comprobar estado",
  },
])("resolves unconfirmed headings from the $locale catalog", (fixture) => {
  const { locale, catalog, headings, actionLabel } = fixture;
  const i18n = setupI18n({
    locale,
    messages: { [locale]: catalog },
    // Override Lingui's development fallback for missing catalog entries.
    missing: "(missing catalog entry)",
  });
  const onRefreshStatus = (): void => {};
  render(
    <I18nProvider i18n={i18n}>
      <MantineProvider>
        {PARTS.map((part) => {
          return (
            <DesktopPartAlert
              key={part}
              part={part}
              canRetry={false}
              isPartStarting
              isRetrying={false}
              isStatusUnconfirmed
              onRetry={onRefreshStatus}
              onRefreshStatus={onRefreshStatus}
            />
          );
        })}
      </MantineProvider>
    </I18nProvider>,
  );
  headings.forEach((heading) => {
    expect(screen.getByText(heading)).toBeInTheDocument();
  });
  expect(screen.getAllByRole("button", { name: actionLabel })).toHaveLength(3);
});
