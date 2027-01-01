import { ActionIcon } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Group, Text } from "@mantine/core";
import { IconX } from "@tabler/icons-react";
import css from "./DataPageHeldVersionLine.module.css";
import { KeepHeldVersionButton } from "./KeepHeldVersionButton";
import type { HeldVersions } from "@/views/DataPageView/storage/HeldVersions/useHeldVersions";
import type { ReactNode } from "react";

type Props = {
  version: HeldVersions["versions"][number];
  hasSeveralVersions: boolean;
  canCopy: boolean;
  copyingId: string | undefined;
  onKeep: (id: string) => Promise<void>;
  onDrop: (id: string) => void;
};

const TIME_FORMAT = { hour: "2-digit", minute: "2-digit" } as const;

/** Shows the copy and close actions for one off-screen held version. */
export function DataPageHeldVersionLine({
  version,
  hasSeveralVersions,
  canCopy,
  copyingId,
  onKeep,
  onDrop,
}: Readonly<Props>): ReactNode {
  const { i18n, t } = useLingui();
  const time = i18n.date(version.heldAt ?? Date.now(), TIME_FORMAT);
  return (
    <Group
      key={version.id}
      className={css.heldVersionLine}
      justify="space-between"
      gap="sm"
    >
      <Text fz={13}>
        {hasSeveralVersions
          ? t`Your version from ${time} is still here.`
          : t`This is the newer version. Yours is still here.`}
      </Text>
      <Group gap="xs">
        {canCopy ? (
          <KeepHeldVersionButton
            id={version.id}
            copyingId={copyingId}
            onKeep={onKeep}
          />
        ) : null}
        <ActionIcon
          variant="subtle"
          color="neutral"
          aria-label={t`Close my version`}
          disabled={copyingId !== undefined}
          onClick={() => {
            onDrop(version.id);
          }}
        >
          <IconX size={16} />
        </ActionIcon>
      </Group>
    </Group>
  );
}
