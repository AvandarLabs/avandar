import { useLingui } from "@lingui/react/macro";
import { Button, Group, Text } from "@mantine/core";
import css from "./DataPageConflictBand.module.css";
import { DataPageConflictMessage } from "./DataPageConflictMessage";
import { KeepHeldVersionButton } from "./KeepHeldVersionButton";
import { PageNoticeBand } from "./PageNoticeBand";
import type { ReactNode, Ref } from "react";

type Props = {
  bandRef: Ref<HTMLDivElement>;
  isSameAuthor: boolean;
  isSavedPage: boolean;
  canCopy: boolean;
  onScreenId: string | undefined;
  copyingId: string | undefined;
  error: string | undefined;
  onShowTheirs: () => void;
  onKeep: (id: string) => Promise<void>;
};

/** Shows the current conflict's choices and copy feedback in PageNotice. */
export function DataPageConflictBand({
  bandRef,
  isSameAuthor,
  isSavedPage,
  canCopy,
  onScreenId,
  copyingId,
  error,
  onShowTheirs,
  onKeep,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <PageNoticeBand bandRef={bandRef}>
      <div className={css.conflictContent}>
        <DataPageConflictMessage
          isSameAuthor={isSameAuthor}
          isSavedPage={isSavedPage}
          canCopy={canCopy}
        />
        <Group gap="sm" className={css.conflictActions}>
          <Button
            variant="default"
            size="compact-sm"
            disabled={copyingId !== undefined}
            onClick={onShowTheirs}
          >{t`Show their version`}</Button>
          {canCopy && onScreenId !== undefined ? (
            <KeepHeldVersionButton
              id={onScreenId}
              copyingId={copyingId}
              onKeep={onKeep}
            />
          ) : null}
        </Group>
      </div>
      {error ? (
        <Text size="sm" mt="sm">
          {error}
        </Text>
      ) : null}
    </PageNoticeBand>
  );
}
