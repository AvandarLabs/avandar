import { ActionIcon } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { CopyButton } from "@mantine/core";
import { IconCheck, IconCopy } from "@tabler/icons-react";
import type { ReactNode } from "react";

type Props = {
  url: string;
};

/** Copies a published dashboard share link to the clipboard. */
export function CopyShareUrlButton({ url }: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <CopyButton value={url}>
      {({ copied, copy }) => {
        return (
          <ActionIcon
            tooltip={copied ? t`Copied!` : t`Copy link`}
            variant="light"
            color={copied ? "teal" : "neutral"}
            size="lg"
            onClick={copy}
            aria-label={t`Copy share link`}
          >
            {copied ? <IconCheck size={18} /> : <IconCopy size={18} />}
          </ActionIcon>
        );
      }}
    </CopyButton>
  );
}
