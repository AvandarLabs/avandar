import { setupI18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { I18nProvider } from "@lingui/react";
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  BACKGROUND_JOB_FEEDBACK_MESSAGES,
  JOB_TYPE_TITLES,
  useBackgroundJobProgressText,
} from "@/hooks/jobs/useBackgroundJobProgressText/useBackgroundJobProgressText";
import type { BackgroundJobProgressCopy } from "@/lib/jobs/makeProgressCopyFromBackgroundJob/makeProgressCopyFromBackgroundJob";
import type { BackgroundJobFeedback } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import type { I18n } from "@lingui/core";
import type { ReactElement, ReactNode } from "react";

function _createWrapper(
  i18nInstance: I18n,
): (props: Readonly<{ children: ReactNode }>) => ReactElement {
  return ({ children }: Readonly<{ children: ReactNode }>) => {
    return <I18nProvider i18n={i18nInstance}>{children}</I18nProvider>;
  };
}

describe("useBackgroundJobProgressText", () => {
  const phaseCases: Array<{
    name: string;
    copy: BackgroundJobProgressCopy;
    expectedMessage: string;
  }> = [
    {
      name: "waiting phase",
      copy: { jobType: "geocode_dataset", phase: { kind: "waiting" } },
      expectedMessage: "Waiting to start…",
    },
    {
      name: "running phase",
      copy: {
        jobType: "geocode_dataset",
        phase: { kind: "running", current: 10, total: 20 },
      },
      expectedMessage: "This keeps going if you close the tab.",
    },
    {
      name: "cancelling phase",
      copy: { jobType: "geocode_dataset", phase: { kind: "cancelling" } },
      expectedMessage: "Cancelling…",
    },
    {
      name: "succeeded phase with plural locations",
      copy: {
        jobType: "geocode_dataset",
        phase: { kind: "succeeded", foundCount: 87, totalCount: 93 },
      },
      expectedMessage: "Found 87 of 93 locations",
    },
    {
      name: "succeeded phase with zero locations",
      copy: {
        jobType: "geocode_dataset",
        phase: { kind: "succeeded", foundCount: 0, totalCount: 0 },
      },
      expectedMessage: "Found 0 of 0 locations",
    },
    {
      name: "succeeded phase with one location",
      copy: {
        jobType: "geocode_dataset",
        phase: { kind: "succeeded", foundCount: 1, totalCount: 1 },
      },
      expectedMessage: "Found 1 of 1 location",
    },
    {
      name: "stoppedAtAllowance phase with plural counts",
      copy: {
        jobType: "geocode_dataset",
        phase: {
          kind: "stoppedAtAllowance",
          foundCount: 1,
          totalCount: 3,
          remainingCount: 2,
        },
      },
      expectedMessage:
        "Found 1 of 3 locations. 2 addresses are not located yet because the workspace has no lookups left this month.",
    },
    {
      name: "stoppedAtAllowance phase with singular location and address",
      copy: {
        jobType: "geocode_dataset",
        phase: {
          kind: "stoppedAtAllowance",
          foundCount: 0,
          totalCount: 1,
          remainingCount: 1,
        },
      },
      expectedMessage:
        "Found 0 of 1 location. 1 address is not located yet because the workspace has no lookups left this month.",
    },
    {
      name: "finished fallback phase",
      copy: { jobType: "geocode_dataset", phase: { kind: "finished" } },
      expectedMessage: "Finished.",
    },
    {
      name: "cancelled phase",
      copy: { jobType: "geocode_dataset", phase: { kind: "cancelled" } },
      expectedMessage:
        "Cancelled. Locations found before you cancelled are kept.",
    },
    {
      name: "failed with provider_unavailable",
      copy: {
        jobType: "geocode_dataset",
        phase: { kind: "failed", errorCode: "provider_unavailable" },
      },
      expectedMessage:
        "The outside service that finds locations did not answer. Locations found so far are kept. Try again later.",
    },
    {
      name: "failed with daily_capacity_reached",
      copy: {
        jobType: "geocode_dataset",
        phase: { kind: "failed", errorCode: "daily_capacity_reached" },
      },
      expectedMessage:
        "Finding locations reached today's limit. Locations found so far are kept. You can continue tomorrow.",
    },
    {
      name: "failed with gave_up",
      copy: {
        jobType: "geocode_dataset",
        phase: { kind: "failed", errorCode: "gave_up" },
      },
      expectedMessage:
        "Finding locations stopped after several tries. Locations found so far are kept. Try again.",
    },
    {
      name: "failed with invalid_payload",
      copy: {
        jobType: "geocode_dataset",
        phase: { kind: "failed", errorCode: "invalid_payload" },
      },
      expectedMessage:
        "The addresses for this run could not be read. Start finding locations again from the dataset.",
    },
    {
      name: "failed with unsupported_job_type",
      copy: {
        jobType: "geocode_dataset",
        phase: { kind: "failed", errorCode: "unsupported_job_type" },
      },
      expectedMessage:
        "Finding locations is not available right now. Try again later, and contact support if it keeps happening.",
    },
    {
      name: "failed with geocoding_reconciliation_required",
      copy: {
        jobType: "geocode_dataset",
        phase: {
          kind: "failed",
          errorCode: "geocoding_reconciliation_required",
        },
      },
      expectedMessage:
        "Finding locations stopped because we are still confirming what the outside service received. Locations found so far are kept. A new run for this dataset cannot start until that is done. Try again later, and contact support if it keeps happening.",
    },
    {
      name: "failed with geocoding_settings_changed",
      copy: {
        jobType: "geocode_dataset",
        phase: { kind: "failed", errorCode: "geocoding_settings_changed" },
      },
      expectedMessage:
        "Finding locations stopped because the address columns or settings of this dataset changed. Start finding locations again from the dataset to use the current ones.",
    },
    {
      name: "failed with geocoding_store_unavailable",
      copy: {
        jobType: "geocode_dataset",
        phase: { kind: "failed", errorCode: "geocoding_store_unavailable" },
      },
      expectedMessage:
        "Finding locations is not available right now. Try again later, and contact support if it keeps happening.",
    },
    {
      name: "failed with unknown error code",
      copy: {
        jobType: "geocode_dataset",
        phase: { kind: "failed", errorCode: "unknown" },
      },
      expectedMessage:
        "Finding locations stopped unexpectedly. Locations found so far are kept. Start finding locations again from the dataset, and contact support if it keeps happening.",
    },
  ];

  it.each(phaseCases)(
    "formats $name with title Finding locations and exact English copy",
    ({ copy, expectedMessage }) => {
      const i18nInstance = setupI18n({ locale: "en", messages: { en: {} } });
      const { result } = renderHook(
        () => {
          return useBackgroundJobProgressText();
        },
        { wrapper: _createWrapper(i18nInstance) },
      );

      expect(result.current(copy)).toEqual({
        title: "Finding locations",
        message: expectedMessage,
      });
    },
  );

  it.each<{ feedback: BackgroundJobFeedback; expected: string }>([
    {
      feedback: "offline",
      expected:
        "You are offline, so progress cannot update. Reconnect to the internet to see the latest progress.",
    },
    {
      feedback: "refresh",
      expected:
        "Could not get the latest progress. We will keep trying. If this message stays, check your internet connection.",
    },
    {
      feedback: "refused",
      expected:
        "Could not cancel. Only the person who started this run, or someone who can edit this dataset, can cancel it. Ask one of them to cancel it.",
    },
    {
      feedback: "cancelFailed",
      expected:
        "We could not confirm that this run was cancelled. Progress here will update if it stopped. If it keeps running, check your internet connection and select Cancel again.",
    },
  ])(
    "translates inline feedback $feedback to the expected English message",
    ({ feedback, expected }) => {
      const i18nInstance = setupI18n({ locale: "en", messages: { en: {} } });
      expect(i18nInstance._(BACKGROUND_JOB_FEEDBACK_MESSAGES[feedback])).toBe(
        expected,
      );
    },
  );

  it("never emits banned technical terms in any title, phase, or feedback copy", () => {
    const i18nInstance = setupI18n({ locale: "en", messages: { en: {} } });
    const { result } = renderHook(
      () => {
        return useBackgroundJobProgressText();
      },
      { wrapper: _createWrapper(i18nInstance) },
    );

    const allMessages = [
      ...phaseCases.flatMap(({ copy }) => {
        const rendered = result.current(copy);
        return [rendered.title, rendered.message];
      }),
      ...Object.values(BACKGROUND_JOB_FEEDBACK_MESSAGES).map((descriptor) => {
        return i18nInstance._(descriptor);
      }),
    ];

    expect(allMessages.join(" ")).not.toMatch(
      /job|geocod|provider|binding|private-sentinel/i,
    );
  });

  it("updates translated title and message when the active locale changes", () => {
    const titleId = JOB_TYPE_TITLES.geocode_dataset.id;
    const finishedId = msg`Finished.`.id;
    const i18nInstance = setupI18n({
      locale: "en",
      messages: {
        en: {},
        es: {
          [titleId]: "Buscando ubicaciones",
          [finishedId]: "Terminado.",
        },
      },
    });
    const copy: BackgroundJobProgressCopy = {
      jobType: "geocode_dataset",
      phase: { kind: "finished" },
    };

    const { result } = renderHook(
      () => {
        return useBackgroundJobProgressText();
      },
      { wrapper: _createWrapper(i18nInstance) },
    );

    expect(result.current(copy)).toEqual({
      title: "Finding locations",
      message: "Finished.",
    });

    act(() => {
      i18nInstance.activate("es");
    });

    expect(result.current(copy)).toEqual({
      title: "Buscando ubicaciones",
      message: "Terminado.",
    });
  });
});
