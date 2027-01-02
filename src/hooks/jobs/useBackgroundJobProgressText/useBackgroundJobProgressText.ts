import { msg, plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useCallback } from "react";
import { match } from "ts-pattern";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { SafeBackgroundJobErrorCode } from "$/platform/ipc/contracts/BackgroundJobContracts";
import type { BackgroundJobProgressCopy } from "@/lib/jobs/makeProgressCopyFromBackgroundJob/makeProgressCopyFromBackgroundJob";
import type { BackgroundJobFeedback } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import type { I18n, MessageDescriptor } from "@lingui/core";

/** Localized user-facing titles keyed by background job type. */
export const JOB_TYPE_TITLES: Record<BackgroundJob.JobType, MessageDescriptor> =
  {
    geocode_dataset: msg`Finding locations`,
  };

/** Localized inline feedback messages keyed by background job feedback kind. */
export const BACKGROUND_JOB_FEEDBACK_MESSAGES: Record<
  BackgroundJobFeedback,
  MessageDescriptor
> = {
  offline: msg`You are offline, so progress cannot update. Reconnect to the internet to see the latest progress.`,
  refresh: msg`Could not get the latest progress. We will keep trying. If this message stays, check your internet connection.`,
  refused: msg`Could not cancel. Only the person who started this run, or someone who can edit this dataset, can cancel it. Ask one of them to cancel it.`,
  cancelFailed: msg`We could not confirm that this run was cancelled. Progress here will update if it stopped. If it keeps running, check your internet connection and select Cancel again.`,
};

const FAILED_PHASE_MESSAGES: Record<
  SafeBackgroundJobErrorCode,
  MessageDescriptor
> = {
  provider_unavailable: msg`The outside service that finds locations did not answer. Locations found so far are kept. Try again later.`,
  daily_capacity_reached: msg`Finding locations reached today's limit. Locations found so far are kept. You can continue tomorrow.`,
  gave_up: msg`Finding locations stopped after several tries. Locations found so far are kept. Try again.`,
  invalid_payload: msg`The addresses for this run could not be read. Start finding locations again from the dataset.`,
  unsupported_job_type: msg`Finding locations is not available right now. Try again later, and contact support if it keeps happening.`,
  geocoding_reconciliation_required: msg`Finding locations stopped because we are still confirming what the outside service received. Locations found so far are kept. A new run for this dataset cannot start until that is done. Try again later, and contact support if it keeps happening.`,
  geocoding_settings_changed: msg`Finding locations stopped because the address columns or settings of this dataset changed. Start finding locations again from the dataset to use the current ones.`,
  geocoding_store_unavailable: msg`Finding locations is not available right now. Try again later, and contact support if it keeps happening.`,
  unknown: msg`Finding locations stopped unexpectedly. Locations found so far are kept. Start finding locations again from the dataset, and contact support if it keeps happening.`,
};

function _formatSucceededMessage(
  options: Readonly<{ foundCount: number; totalCount: number; i18n: I18n }>,
): string {
  const { foundCount, totalCount, i18n } = options;
  return i18n._(
    msg`Found ${foundCount} of ${plural(totalCount, {
      one: "# location",
      other: "# locations",
    })}`,
  );
}

function _formatStoppedAtAllowanceMessage(
  options: Readonly<{
    foundCount: number;
    totalCount: number;
    remainingCount: number;
    i18n: I18n;
  }>,
): string {
  const { foundCount, totalCount, remainingCount, i18n } = options;
  return i18n._(
    msg`Found ${foundCount} of ${plural(totalCount, {
      one: "# location",
      other: "# locations",
    })}. ${plural(remainingCount, {
      one: "# address is not located yet because the workspace has no lookups left this month.",
      other:
        "# addresses are not located yet because the workspace has no lookups left this month.",
    })}`,
  );
}

function _formatPhaseMessage(
  options: Readonly<{
    phase: BackgroundJobProgressCopy["phase"];
    i18n: I18n;
  }>,
): string {
  const { phase, i18n } = options;
  return match(phase)
    .with({ kind: "waiting" }, () => {
      return i18n._(msg`Waiting to start…`);
    })
    .with({ kind: "running" }, () => {
      return i18n._(msg`This keeps going if you close the tab.`);
    })
    .with({ kind: "cancelling" }, () => {
      return i18n._(msg`Cancelling…`);
    })
    .with({ kind: "succeeded" }, ({ foundCount, totalCount }) => {
      return _formatSucceededMessage({ foundCount, totalCount, i18n });
    })
    .with(
      { kind: "stoppedAtAllowance" },
      ({ foundCount, totalCount, remainingCount }) => {
        return _formatStoppedAtAllowanceMessage({
          foundCount,
          totalCount,
          remainingCount,
          i18n,
        });
      },
    )
    .with({ kind: "finished" }, () => {
      return i18n._(msg`Finished.`);
    })
    .with({ kind: "cancelled" }, () => {
      return i18n._(
        msg`Cancelled. Locations found before you cancelled are kept.`,
      );
    })
    .with({ kind: "failed" }, ({ errorCode }) => {
      return i18n._(FAILED_PHASE_MESSAGES[errorCode]);
    })
    .exhaustive();
}

/**
 * Returns a reactive formatter that translates a structured
 * {@link BackgroundJobProgressCopy} into localized `{ title, message }` text.
 *
 * Use it in UI components that show progress, such as a floating progress
 * indicator, so active progress and retained outcomes re-translate
 * automatically when the locale changes.
 */
export function useBackgroundJobProgressText(): (
  copy: BackgroundJobProgressCopy,
) => { title: string; message: string } {
  const { i18n } = useLingui();
  const locale = i18n.locale;

  return useCallback(
    (copy: BackgroundJobProgressCopy) => {
      // Keep `locale` in the dependency list so memoized callers receive a
      // fresh formatter when `i18n.activate` mutates the same `i18n` instance.
      void locale;
      return {
        title: i18n._(JOB_TYPE_TITLES[copy.jobType]),
        message: _formatPhaseMessage({ phase: copy.phase, i18n }),
      };
    },
    [i18n, locale],
  );
}
