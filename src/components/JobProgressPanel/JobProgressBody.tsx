import { Progress, Text } from "@mantine/core";
import css from "@/components/JobProgressPanel/JobProgressPanel.module.css";
import type { JobEntry } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import type { ReactNode } from "react";

type Props = {
  entry: JobEntry;
};

/** Progress bar or error message body for a single job indicator. */
export function JobProgressBody({ entry }: Readonly<Props>): ReactNode {
  if (entry.status === "error") {
    return (
      <Text size="xs" className={css.jobProgressErrorMessage}>
        {entry.message}
      </Text>
    );
  }
  const isIndeterminate = entry.status === "indeterminate";
  const value = isIndeterminate
    ? 100
    : entry.total > 0
      ? (entry.current / entry.total) * 100
      : 0;
  return (
    <>
      <Progress
        value={value}
        striped={isIndeterminate}
        animated={isIndeterminate}
        size="sm"
        radius="xl"
        color="primary"
      />
      {entry.detail ? (
        <Text size="xs" className={css.jobProgressDetail}>
          {entry.detail}
        </Text>
      ) : null}
    </>
  );
}
