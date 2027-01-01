import { useLingui } from "@lingui/react/macro";
import { ActionIcon, Button } from "@mantine/core";
import { IconX } from "@tabler/icons-react";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import type {
  JobEntry,
  JobId,
} from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import type { ReactNode } from "react";

type Props = {
  id: JobId;
  entry: JobEntry;
  title: string;
};

/**
 * Title-row action control for {@link JobProgressIndicator}: renders a Cancel
 * button for eligible active entries with a cancel handler, or a Dismiss icon
 * button for ended entries.
 */
export function JobProgressTitleAction(props: Readonly<Props>): ReactNode {
  const { id, entry, title } = props;
  const { t } = useLingui();

  if (entry.status === "done" || entry.status === "error") {
    return (
      <ActionIcon
        variant="subtle"
        size="sm"
        color="neutral"
        aria-label={t`Dismiss ${props.title}`}
        onClick={() => {
          JobProgressStore.finishJob(id);
        }}
      >
        <IconX size={14} />
      </ActionIcon>
    );
  }

  const isCancelling = entry.background?.copy.phase.kind === "cancelling";
  if (entry.onCancel === undefined || isCancelling) {
    return null;
  }

  return (
    <Button
      variant="subtle"
      size="compact-xs"
      color="neutral"
      aria-label={t`Cancel ${title}`}
      onClick={entry.onCancel}
    >
      {t`Cancel`}
    </Button>
  );
}
