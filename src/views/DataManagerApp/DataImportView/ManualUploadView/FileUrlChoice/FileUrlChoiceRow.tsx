import { formatFileSize } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { Text, UnstyledButton } from "@mantine/core";
import css from "@/views/DataManagerApp/DataImportView/ManualUploadView/FileUrlChoice/FileUrlChoice.module.css";
import type { FileUrlChoiceMember } from "$/fileUrl/AcquiredPastedFile";
import type { ReactNode } from "react";

type Props = {
  member: FileUrlChoiceMember;
  isBusy: boolean;
  onChoose: (member: FileUrlChoiceMember) => void;
};

/** Single selectable file entry offered when a pasted URL contains many. */
export function FileUrlChoiceRow({
  member,
  isBusy,
  onChoose,
}: Readonly<Props>): ReactNode {
  const { i18n, t } = useLingui();
  return (
    <UnstyledButton
      className={css.choiceRow}
      disabled={isBusy}
      aria-label={t`Import ${member.path}`}
      onClick={() => {
        onChoose(member);
      }}
    >
      <Text size="sm" truncate className={css.choiceName}>
        {member.path}
      </Text>
      <Text size="xs" c="dimmed" className={css.choiceSize}>
        {formatFileSize(member.size, { locale: i18n.locale })}
      </Text>
    </UnstyledButton>
  );
}
