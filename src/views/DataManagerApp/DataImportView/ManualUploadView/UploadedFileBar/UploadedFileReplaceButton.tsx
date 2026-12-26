import { MIMEType } from "@avandar/utils";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button, FileButton } from "@mantine/core";
import type { ReactNode } from "react";

const ACCEPTED_MIME_TYPES = [
  MIMEType.TEXT_CSV,
  MIMEType.APPLICATION_MS_EXCEL,
  MIMEType.APPLICATION_OPENXML_EXCEL,
  MIMEType.APPLICATION_PDF,
].join(",");

type Props = {
  isBusy: boolean;
  onReplace: (file: File) => void;
};

/** File-picker button that replaces the currently uploaded manual file. */
export function UploadedFileReplaceButton({
  isBusy,
  onReplace,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <FileButton
      accept={ACCEPTED_MIME_TYPES}
      onChange={(replacementFile) => {
        if (replacementFile) {
          onReplace(replacementFile);
        }
      }}
    >
      {(fileButtonProps) => {
        return (
          <Button
            {...fileButtonProps}
            variant="subtle"
            size="compact-sm"
            color="neutral"
            disabled={isBusy}
            aria-label={t`Replace the uploaded file`}
          >
            <Trans>Replace</Trans>
          </Button>
        );
      }}
    </FileButton>
  );
}
