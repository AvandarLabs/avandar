import { Progress, Text } from "@mantine/core";
import { JobProgressFeedback } from "@/components/JobProgressPanel/JobProgressFeedback";
import css from "@/components/JobProgressPanel/JobProgressPanel.module.css";
import type { JobEntry } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import type { ReactNode } from "react";

type Props = {
  entry: JobEntry;
  message: string | undefined;
};

function _isIndeterminate(entry: JobEntry): boolean {
  if (entry.status !== "determinate") {
    return true;
  }
  const phaseKind = entry.background?.copy.phase.kind;
  if (phaseKind === "waiting" || phaseKind === "cancelling") {
    return true;
  }
  return !Number.isFinite(entry.total) || entry.total <= 0;
}

function _getProgressValue(entry: JobEntry): number {
  if (_isIndeterminate(entry) || entry.status !== "determinate") {
    return 100;
  }
  const rawPercent = (entry.current / entry.total) * 100;
  if (!Number.isFinite(rawPercent)) {
    return 0;
  }
  return Math.min(100, Math.max(0, rawPercent));
}

/**
 * Progress bar, outcome text, or error message body for a single
 * {@link JobProgressIndicator}, including inline feedback when present.
 */
export function JobProgressBody({
  entry,
  message,
}: Readonly<Props>): ReactNode {
  const feedback = entry.background?.feedback;

  if (entry.status === "error" || entry.status === "done") {
    const className =
      entry.status === "error"
        ? css.jobProgressErrorMessage
        : css.jobProgressDoneMessage;
    return (
      <>
        <Text size="xs" className={className}>
          {message}
        </Text>
        <JobProgressFeedback feedback={feedback} />
      </>
    );
  }

  const isIndeterminate = _isIndeterminate(entry);
  return (
    <>
      <Progress
        value={_getProgressValue(entry)}
        striped={isIndeterminate}
        animated={isIndeterminate}
        size="sm"
        radius="xl"
        color="primary"
      />
      {message ? (
        <Text size="xs" className={css.jobProgressDetail}>
          {message}
        </Text>
      ) : null}
      <JobProgressFeedback feedback={feedback} />
    </>
  );
}
