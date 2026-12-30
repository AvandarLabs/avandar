import { useLingui } from "@lingui/react/macro";
import { Button, Stack, Text } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  canRead: boolean;
  isReloading: boolean;
  isOffline: boolean;
  onReload: () => Promise<void>;
};

/** Renders the reload button and its offline feedback for ReloadNotice. */
export function ReloadAction({
  canRead,
  isReloading,
  isOffline,
  onReload,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <Stack align="center" gap="sm">
      <Button
        variant={canRead ? "default" : "filled"}
        size={canRead ? "compact-sm" : "sm"}
        loading={isReloading}
        onClick={() => {
          void onReload();
        }}
      >
        {canRead ? t`Reload to edit` : t`Reload`}
      </Button>
      {isOffline ? (
        <Text
          role="status"
          size="sm"
        >{t`No connection. Check your internet, then choose "Reload" again.`}</Text>
      ) : null}
    </Stack>
  );
}
