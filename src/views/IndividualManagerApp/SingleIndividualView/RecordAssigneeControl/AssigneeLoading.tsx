import { useLingui } from "@lingui/react/macro";
import { Skeleton, UnstyledButton } from "@mantine/core";
import css from "@/views/IndividualManagerApp/SingleIndividualView/RecordAssigneeControl/RecordAssigneeControl.module.css";
import type { ReactNode } from "react";

type Props = {
  canEdit: boolean;
};

/**
 * Placeholder shown by `RecordAssigneeControl` while workspace members load.
 * Editors see a disabled trigger; other users see a busy status span.
 */
export function AssigneeLoading({ canEdit }: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const placeholder = <Skeleton height={14} width={96} aria-hidden />;
  return canEdit ? (
    <UnstyledButton
      className={css.recordAssigneeControlTrigger}
      aria-label={t`Assigned to`}
      aria-busy
      disabled
    >
      {placeholder}
    </UnstyledButton>
  ) : (
    <span role="status" aria-label={t`Assigned to`} aria-busy>
      {placeholder}
    </span>
  );
}
