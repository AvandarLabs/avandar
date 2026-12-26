import { useLingui } from "@lingui/react/macro";
import { ActionIcon, Text } from "@mantine/core";
import { IconX } from "@tabler/icons-react";
import { JobProgressBody } from "@/components/JobProgressPanel/JobProgressBody";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import css from "./JobProgressPanel.module.css";
import type {
  JobEntry,
  JobId,
} from "@/lib/utils/state/JobProgressStore/JobProgressStore";

type Props = {
  id: JobId;
  entry: JobEntry;
};

/**
 * One indicator for a single live job tracked by {@link JobProgressStore}: an
 * indeterminate or determinate progress bar, or a dismissible error message.
 */
export function JobProgressIndicator({ id, entry }: Props): JSX.Element {
  const { t } = useLingui();
  const isError = entry.status === "error";

  return (
    <div
      className={css.jobProgressIndicator}
      role={isError ? "alert" : "status"}
      aria-live={isError ? undefined : "polite"}
      aria-label={entry.label}
    >
      <div className={css.jobProgressTitleRow}>
        <Text size="sm" fw={600} className={css.jobProgressLabel}>
          {entry.label}
        </Text>
        {isError ? (
          <ActionIcon
            variant="subtle"
            size="sm"
            color="neutral"
            aria-label={t`Dismiss ${entry.label}`}
            onClick={() => {
              JobProgressStore.finishJob(id);
            }}
          >
            <IconX size={14} />
          </ActionIcon>
        ) : null}
      </div>

      <JobProgressBody entry={entry} />
    </div>
  );
}
