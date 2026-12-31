import { setupI18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { messages } from "@/i18n/locales/en/messages";
import { DesktopAccountSection } from "../DesktopAccountSection";
import type { HostSnapshot } from "$/platform/ipc/contracts/HostContracts";
import type { PartRetryUiState } from "../DesktopErrorClassification";

const FAILED_SESSION: HostSnapshot = {
  seq: 1,
  platform: "desktop",
  parts: { session: "failed", database: "ready", query: "ready" },
  partErrors: {
    session: {
      code: "credential_store_locked",
      retryable: true,
      details: {},
    },
  },
};

const UNFINISHED_SIGN_OUT = {
  session: { seq: 1, state: "storeLocked" },
  isOffline: false,
  hasReadError: false,
  isSigningOut: false,
  hasSignOutError: true,
} as const;

function _renderWithRetryState(sessionRetryState?: PartRetryUiState): void {
  const i18n = setupI18n({ locale: "en", messages: { en: messages } });

  render(
    <I18nProvider i18n={i18n}>
      <MantineProvider>
        <DesktopAccountSection
          account={UNFINISHED_SIGN_OUT}
          snapshot={FAILED_SESSION}
          sessionRetryState={sessionRetryState}
        />
      </MantineProvider>
    </I18nProvider>,
  );
}

afterEach(cleanup);

describe("DesktopAccountSection", () => {
  it("asks for a Retry while the session part offers one", () => {
    _renderWithRetryState();

    expect(screen.getByRole("alert")).toHaveTextContent("select Retry below");
  });

  it.each([
    { retryable: false, hasFailedAttempt: true },
    { retryable: true, hasFailedAttempt: true, isStatusUnconfirmed: true },
  ])("asks for a restart when no Retry is offered: %o", (retryState) => {
    _renderWithRetryState(retryState);

    expect(screen.getByRole("alert")).toHaveTextContent("restart Avandar");
    expect(screen.getByRole("alert")).not.toHaveTextContent("Retry");
  });
});
