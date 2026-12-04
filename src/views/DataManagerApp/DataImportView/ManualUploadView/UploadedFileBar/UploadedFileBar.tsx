import { formatFileSize } from "@avandar/utils";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Text } from "@mantine/core";
import css from "@/views/DataManagerApp/DataImportView/ManualUploadView/UploadedFileBar/UploadedFileBar.module.css";
import { UploadedFileReplaceButton } from "@/views/DataManagerApp/DataImportView/ManualUploadView/UploadedFileBar/UploadedFileReplaceButton";
import { DatasetSourceIcon } from "@/views/DataManagerApp/DatasetSourceIcon";
import type { DatasetSource } from "$/models/datasets/DatasetSource/DatasetSource";
import type { ReactNode } from "react";

type Props = {
  file: File;

  /** What the file was read as, which decides the mark shown beside it. */
  sourceType: DatasetSource.SourceType;

  /** Called with a replacement file. Parsing restarts immediately. */
  onReplace: (file: File) => void;

  /** True while a file is being read, which disables replacing it. */
  isBusy: boolean;

  /** Returns to the link field so a different address can be pasted. */
  onUseLink?: () => void;
};

/**
 * What the dropzone collapses into once a file has been read: the file's
 * identity, and the actions still available on it.
 */
export function UploadedFileBar({
  file,
  sourceType,
  onReplace,
  isBusy,
  onUseLink,
}: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();

  return (
    <Group gap="sm" wrap="nowrap" className={css.uploadedFileBar}>
      <span className={css.uploadedFileBarIcon}>
        <DatasetSourceIcon sourceType={sourceType} size={18} />
      </span>
      <Text size="sm" fw={500} truncate className={css.uploadedFileBarName}>
        {file.name}
      </Text>
      <Text size="xs" c="dimmed" className={css.uploadedFileBarSize}>
        {formatFileSize(file.size, { locale: i18n.locale })}
      </Text>
      {onUseLink ? (
        <Button
          variant="subtle"
          size="compact-sm"
          color="neutral"
          disabled={isBusy}
          onClick={onUseLink}
        >
          <Trans>Use a link</Trans>
        </Button>
      ) : null}
      <UploadedFileReplaceButton isBusy={isBusy} onReplace={onReplace} />
    </Group>
  );
}
