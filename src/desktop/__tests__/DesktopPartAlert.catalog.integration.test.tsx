import { noop } from "@avandar/utils";
import { setupI18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { prop } from "@utils/objects/hofs/prop/prop";
import { messages as arabic } from "@/i18n/locales/ar/messages";
import { messages as english } from "@/i18n/locales/en/messages";
import { messages as spanish } from "@/i18n/locales/es/messages";
import { messages as french } from "@/i18n/locales/fr/messages";
import { messages as portuguese } from "@/i18n/locales/pt/messages";
import { messages as swahili } from "@/i18n/locales/sw/messages";
import { messages as simplifiedChinese } from "@/i18n/locales/zh-Hans/messages";
import { messages as traditionalChinese } from "@/i18n/locales/zh-Hant/messages";
import { DesktopPartAlert } from "../DesktopPartAlert";
import type {
  HostErrorCode,
  Part,
} from "$/platform/ipc/contracts/HostContracts";
import type { ReactNode } from "react";

const PARTS: readonly Part[] = ["session", "database", "query"];

const CODES_WITH_OWN_COPY: readonly HostErrorCode[] = [
  "profile_in_use",
  "storage_unavailable",
  "insufficient_space",
  "profile_lease_lost",
  "credential_store_locked",
  "credential_access_denied",
  "session_not_configured",
];

const CODES_WITHOUT_RETRY: readonly HostErrorCode[] = [
  "profile_lease_lost",
  "session_not_configured",
];

const MISSING = "(missing catalog entry)";

const CATALOGS = [
  { locale: "ar", catalog: arabic },
  { locale: "en", catalog: english },
  { locale: "es", catalog: spanish },
  { locale: "fr", catalog: french },
  { locale: "pt", catalog: portuguese },
  { locale: "sw", catalog: swahili },
  { locale: "zh-Hans", catalog: simplifiedChinese },
  { locale: "zh-Hant", catalog: traditionalChinese },
];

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
    missing: MISSING,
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

it.each(CATALOGS)(
  "explains every startup failure from the $locale catalog",
  (fixture) => {
    const { locale, catalog } = fixture;
    const i18n = setupI18n({
      locale,
      messages: { [locale]: catalog },
      missing: MISSING,
    });
    render(
      <I18nProvider i18n={i18n}>
        <MantineProvider>
          {[true, false].flatMap((canRetry) => {
            return CODES_WITH_OWN_COPY.map((errorCode) => {
              return (
                <DesktopPartAlert
                  key={`${errorCode}-${canRetry}`}
                  part="session"
                  errorCode={errorCode}
                  canRetry={canRetry}
                  isRetrying={false}
                  onRetry={noop}
                />
              );
            });
          })}
        </MantineProvider>
      </I18nProvider>,
    );
    const alertTexts = screen.getAllByRole("alert").map(prop("textContent"));
    // A failure without a retry reads the same whatever the part allows.
    expect(new Set(alertTexts).size).toBe(
      alertTexts.length - CODES_WITHOUT_RETRY.length,
    );
    expect(alertTexts.join()).not.toContain(MISSING);
    expect(screen.getAllByRole("button")).toHaveLength(
      CODES_WITH_OWN_COPY.length - CODES_WITHOUT_RETRY.length,
    );
  },
);

it("advises a restart of the computer only once after a failed Retry", () => {
  const i18n = setupI18n({ locale: "en", messages: { en: english } });
  render(
    <I18nProvider i18n={i18n}>
      <MantineProvider>
        {PARTS.flatMap((part) => {
          return CODES_WITH_OWN_COPY.map((errorCode) => {
            return (
              <DesktopPartAlert
                key={`${part}-${errorCode}`}
                part={part}
                errorCode={errorCode}
                canRetry
                hasFailedRetryAttempt
                isRetrying={false}
                onRetry={noop}
              />
            );
          });
        })}
      </MantineProvider>
    </I18nProvider>,
  );
  const alerts = screen.getAllByRole("alert").filter((alert) => {
    return within(alert).queryByRole("button", { name: "Retry" }) !== null;
  });
  expect(alerts).toHaveLength(
    PARTS.length * (CODES_WITH_OWN_COPY.length - CODES_WITHOUT_RETRY.length),
  );
  alerts.forEach((alert) => {
    expect(alert.textContent?.match(/restart your computer/gi)).toHaveLength(1);
  });
});

it.each(CATALOGS)(
  "adds the next step after a failed Retry from the $locale catalog",
  ({ locale, catalog }) => {
    const i18n = setupI18n({
      locale,
      messages: { [locale]: catalog },
      missing: MISSING,
    });
    const makeAlert = (hasFailedRetryAttempt: boolean): ReactNode => {
      return (
        <DesktopPartAlert
          part="session"
          errorCode="profile_in_use"
          canRetry
          hasFailedRetryAttempt={hasFailedRetryAttempt}
          isRetrying={false}
          onRetry={noop}
        />
      );
    };
    render(
      <I18nProvider i18n={i18n}>
        <MantineProvider>
          {makeAlert(false)}
          {makeAlert(true)}
        </MantineProvider>
      </I18nProvider>,
    );
    const [first, afterRetry] = screen.getAllByRole("alert").map((alert) => {
      return within(alert)
        .getAllByText(/\S/, { selector: "p" })
        .map(prop("textContent"));
    });
    expect(first).toHaveLength(1);
    expect(afterRetry).toEqual([...(first ?? []), expect.stringMatching(/\S/)]);
    expect(afterRetry).not.toContain(MISSING);
  },
);
