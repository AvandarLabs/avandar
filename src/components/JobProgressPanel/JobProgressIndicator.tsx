import { Text } from "@mantine/core";
import { JobProgressBody } from "@/components/JobProgressPanel/JobProgressBody";
import { JobProgressTitleAction } from "@/components/JobProgressPanel/JobProgressTitleAction";
import { useBackgroundJobProgressText } from "@/hooks/jobs/useBackgroundJobProgressText/useBackgroundJobProgressText";
import css from "./JobProgressPanel.module.css";
import type {
  JobEntry,
  JobId,
} from "@/lib/utils/state/JobProgressStore/JobProgressStore";

type Props = {
  id: JobId;
  entry: JobEntry;
};

function _getOrdinaryMessage(entry: JobEntry): string | undefined {
  if (entry.status === "done" || entry.status === "error") {
    return entry.message;
  }
  return entry.detail;
}

/**
 * One indicator for a single live job tracked by {@link JobProgressStore}: an
 * indeterminate or determinate progress bar with optional cancellation, or a
 * dismissible outcome or error message.
 */
export function JobProgressIndicator({
  id,
  entry,
}: Readonly<Props>): JSX.Element {
  const getProgressText = useBackgroundJobProgressText();
  const translated =
    entry.background === undefined
      ? undefined
      : getProgressText(entry.background.copy);
  const title = translated?.title ?? entry.label;
  const message = translated?.message ?? _getOrdinaryMessage(entry);
  const isError = entry.status === "error";

  return (
    <div
      className={css.jobProgressIndicator}
      role={isError ? "alert" : "status"}
      aria-live={isError ? undefined : "polite"}
      aria-label={title}
    >
      <div className={css.jobProgressTitleRow}>
        <Text size="sm" fw={600} className={css.jobProgressLabel}>
          {title}
        </Text>
        <JobProgressTitleAction id={id} entry={entry} title={title} />
      </div>

      <JobProgressBody entry={entry} message={message} />
    </div>
  );
}
