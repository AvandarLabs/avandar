import { Paper } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Box, Group, Text } from "@mantine/core";
import { useRef, useState } from "react";
import { AppSlateEmptyState } from "@/components/AppSlateEmptyState/AppSlateEmptyState";
import { reloadLatestVersion } from "@/lib/offline/reloadLatestVersion/reloadLatestVersion";
import { pageReloads } from "./pageReloads";
import { ReloadAction } from "./ReloadAction";
import css from "./ReloadNotice.module.css";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { ReactNode } from "react";

type Props = {
  dataPageId?: DataPage.Id;
  canRead?: boolean;
  withPaper?: boolean;
};

/** Coordinates a safe reload and reports when the browser is offline. */
export function usePageReload(dataPageId: DataPage.Id | undefined): {
  alreadyTried: boolean;
  isReloading: boolean;
  isOffline: boolean;
  onReload: () => Promise<void>;
} {
  const [alreadyTried] = useState(() => {
    return dataPageId !== undefined && pageReloads.hasReloaded(dataPageId);
  });
  const [isReloading, setReloading] = useState(false);
  const [isOffline, setOffline] = useState(false);
  const pending = useRef(false);
  const onReload = async () => {
    if (pending.current) {
      return;
    }
    pending.current = true;
    setReloading(true);
    setOffline(false);
    if (dataPageId !== undefined) {
      pageReloads.remember(dataPageId);
    }
    const outcome = await reloadLatestVersion();
    if (outcome === "no_connection") {
      if (dataPageId !== undefined) {
        pageReloads.clear(dataPageId);
      }
      setOffline(true);
      setReloading(false);
      pending.current = false;
    }
  };
  return { alreadyTried, isReloading, isOffline, onReload };
}

function _renderReloadEmptyState({
  title,
  message,
  withPaper,
  action,
}: Readonly<{
  title: string;
  message: string;
  withPaper: boolean;
  action: ReactNode;
}>): ReactNode {
  const notice = (
    <AppSlateEmptyState
      className={css.reloadNotice}
      title={title}
      message={message}
      messageColor={withPaper ? "neutral.7" : undefined}
      action={action}
    />
  );
  return withPaper ? (
    <Paper maw={720} mx="auto" p={0}>
      {notice}
    </Paper>
  ) : (
    notice
  );
}

/**
 * Gives unsupported page formats one safe reload action in editors and viewers.
 */
export function ReloadNotice({
  dataPageId,
  canRead = false,
  withPaper = false,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { alreadyTried, isReloading, isOffline, onReload } =
    usePageReload(dataPageId);
  const message = alreadyTried
    ? t`This page can't be opened here yet. Ask your workspace admin.`
    : canRead
      ? t`This page was made with a newer version of Avandar. You can read it.`
      : t`This page was made with a newer version of Avandar.`;
  const action = alreadyTried ? null : (
    <ReloadAction
      canRead={canRead}
      isReloading={isReloading}
      isOffline={isOffline}
      onReload={onReload}
    />
  );
  if (canRead) {
    return (
      <Box className={css.reloadNoticeBand} px="lg" py="sm">
        <Group justify="space-between" gap="sm">
          <Text size="sm">{message}</Text>
          {action}
        </Group>
      </Box>
    );
  }
  return _renderReloadEmptyState({
    title: alreadyTried ? message : t`Reload to open this page`,
    message: alreadyTried
      ? t`This page was made with a newer version of Avandar.`
      : message,
    withPaper,
    action,
  });
}
