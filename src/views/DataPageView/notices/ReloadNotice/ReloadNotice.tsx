import { useLingui } from "@lingui/react/macro";
import { Box, Button, Group, Stack, Text } from "@mantine/core";
import { useRef, useState } from "react";
import { AppSlateEmptyState } from "@/components/AppSlateEmptyState/AppSlateEmptyState";
import { reloadLatestVersion } from "@/lib/offline/reloadLatestVersion/reloadLatestVersion";
import { pageReloads } from "./pageReloads";
import css from "./ReloadNotice.module.css";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { ReactNode } from "react";

type Props = { dataPageId?: DataPage.Id; canRead?: boolean };

/** Gives unsupported page formats one safe reload action in editors and viewers. */
export function ReloadNotice({ dataPageId, canRead = false }: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const [alreadyTried] = useState(() => dataPageId !== undefined && pageReloads.hasReloaded(dataPageId));
  const [isReloading, setReloading] = useState(false);
  const [isOffline, setOffline] = useState(false);
  const pending = useRef(false);
  const onReload = async () => {
    if (pending.current) { return; }
    pending.current = true;
    setReloading(true);
    setOffline(false);
    if (dataPageId !== undefined) { pageReloads.remember(dataPageId); }
    const outcome = await reloadLatestVersion();
    if (outcome === "no_connection") {
      if (dataPageId !== undefined) { pageReloads.clear(dataPageId); }
      setOffline(true);
      setReloading(false);
      pending.current = false;
    }
  };
  const message = alreadyTried
    ? t`This page can't be opened here yet. Ask your workspace admin.`
    : canRead
      ? t`This page was made with a newer version of Avandar. You can read it.`
      : t`This page was made with a newer version of Avandar.`;
  const action = alreadyTried ? null : (
    <Stack align="center" gap="sm">
      <Button variant={canRead ? "default" : "filled"} size={canRead ? "compact-sm" : "sm"} loading={isReloading} onClick={() => { void onReload(); }}>
        {canRead ? t`Reload to edit` : t`Reload`}
      </Button>
      {isOffline ? <Text role="status" size="sm">{t`No connection. Check your internet, then choose "Reload" again.`}</Text> : null}
    </Stack>
  );
  return canRead ? (
    <Box className={css.band} px="lg" py="sm">
      <Group justify="space-between" gap="sm"><Text size="sm">{message}</Text>{action}</Group>
    </Box>
  ) : <AppSlateEmptyState className={css.notice} title={alreadyTried ? message : t`Reload to open this page`} message={alreadyTried ? t`This page was made with a newer version of Avandar.` : message} action={action} />;
}
