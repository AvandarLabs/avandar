/**
 * Single root test shell component mounting `useBackgroundJobLifecycle`,
 * `BackgroundJobsReattacher`, and `JobProgressPanel` inside test providers.
 */
import { AvaQueryProvider } from "@avandar/query-hooks";
import { setupI18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { BackgroundJobsReattacher } from "@/components/BackgroundJobsReattacher/BackgroundJobsReattacher";
import { JobProgressPanel } from "@/components/JobProgressPanel/JobProgressPanel";
import { useBackgroundJobLifecycle } from "@/hooks/jobs/useBackgroundJobLifecycle/useBackgroundJobLifecycle";
import type { QueryClient } from "@tanstack/react-query";
import type { ReactElement, ReactNode } from "react";
import type { Mock } from "vitest";

const testI18n = setupI18n({ locale: "en", messages: { en: {} } });

/** Props accepted by the test shell tree wrapper component. */
export type ShellTreeProps = Readonly<{
  showShell?: boolean;
  children?: ReactNode;
}>;

type Props = ShellTreeProps &
  Readonly<{
    queryClient: QueryClient;
    onError: Mock;
    strict: boolean;
  }>;

/** Root test harness wrapper hosting lifecycle, reattacher, and panel. */
export function ShellHost({
  queryClient,
  onError,
  strict,
  showShell = true,
  children,
}: Props): ReactElement {
  useBackgroundJobLifecycle(queryClient);
  const inner = (
    <MantineProvider>
      <I18nProvider i18n={testI18n}>
        <AvaQueryProvider onError={onError}>
          <QueryClientProvider client={queryClient}>
            {showShell ? (
              <>
                <BackgroundJobsReattacher />
                <JobProgressPanel />
              </>
            ) : null}
            {children}
          </QueryClientProvider>
        </AvaQueryProvider>
      </I18nProvider>
    </MantineProvider>
  );
  return strict ? <StrictMode>{inner}</StrictMode> : inner;
}
