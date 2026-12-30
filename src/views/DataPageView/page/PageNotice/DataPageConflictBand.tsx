import { useLingui } from "@lingui/react/macro";
import { Box, Button, Group, Text } from "@mantine/core";
import { DataPageConflictMessage } from "./DataPageConflictMessage";
import { KeepHeldVersionButton } from "./KeepHeldVersionButton";
import css from "./PageNotice.module.css";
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
export function DataPageConflictBand(props: Readonly<Props>): ReactNode {
  const { onScreenId, copyingId, error } = props;
  const { t } = useLingui();
  return (
    <Box ref={props.bandRef} className={css.band} tabIndex={-1} role="alert">
      <div className={css.conflictContent}>
        <DataPageConflictMessage
          isSameAuthor={props.isSameAuthor}
          isSavedPage={props.isSavedPage}
          canCopy={props.canCopy}
        />
        <Group gap="sm" className={css.actions}>
          <Button
            variant="default"
            size="compact-sm"
            disabled={copyingId !== undefined}
            onClick={props.onShowTheirs}
          >{t`Show their version`}</Button>
          {props.canCopy && onScreenId !== undefined ? (
            <KeepHeldVersionButton
              id={onScreenId}
              copyingId={copyingId}
              onKeep={props.onKeep}
            />
          ) : null}
        </Group>
      </div>
      {error ? (
        <Text size="sm" mt="sm">
          {error}
        </Text>
      ) : null}
    </Box>
  );
}
