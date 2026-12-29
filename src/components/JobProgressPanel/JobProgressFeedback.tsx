import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import css from "@/components/JobProgressPanel/JobProgressPanel.module.css";
import { BACKGROUND_JOB_FEEDBACK_MESSAGES } from "@/hooks/jobs/useBackgroundJobProgressText/useBackgroundJobProgressText";
import type { BackgroundJobFeedback } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import type { ReactNode } from "react";

type Props = {
  feedback: BackgroundJobFeedback | undefined;
};

/**
 * Renders owner-bound inline feedback inside {@link JobProgressBody} when a
 * background job reports an offline, refresh, or cancellation notice.
 */
export function JobProgressFeedback({
  feedback,
}: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  if (feedback === undefined) {
    return null;
  }
  return (
    <Text size="xs" className={css.jobProgressFeedback}>
      {i18n._(BACKGROUND_JOB_FEEDBACK_MESSAGES[feedback])}
    </Text>
  );
}
