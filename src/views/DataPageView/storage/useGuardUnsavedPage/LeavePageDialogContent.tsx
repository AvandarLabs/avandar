import { Plural, useLingui } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { useEffect, useRef } from "react";
import { HeldPageDialogActions } from "./HeldPageDialogActions";
import { LeavePageDialogActions } from "./LeavePageDialogActions";
import type { ComponentProps, ReactNode, RefObject } from "react";

type Props = ComponentProps<typeof HeldPageDialogActions> & {
  held: boolean;
  pictures: boolean;
  isFinalizingPictures: boolean;
  error: string | undefined;
  onLeave: () => void;
};

function useFinalizingFocus(
  isFinalizingPictures: boolean,
): RefObject<HTMLDivElement | null> {
  const content = useRef<HTMLDivElement>(null);
  const focusFinalizingContent = () => {
    if (isFinalizingPictures) {
      content.current?.focus();
    }
  };
  useEffect(focusFinalizingContent, [isFinalizingPictures]);
  return content;
}

/** Renders the warning and choices inside LeavePageDialog. */
export function LeavePageDialogContent(props: Readonly<Props>): ReactNode {
  const { held, pictures, isFinalizingPictures, error, onLeave, ...actions } =
    props;
  const { t } = useLingui();
  const content = useFinalizingFocus(isFinalizingPictures);
  return (
    <Stack
      ref={content}
      tabIndex={isFinalizingPictures ? 0 : undefined}
      gap="md"
    >
      <Text>
        {held ? (
          t`You changed this page, and someone else did too. Your version is not saved yet.`
        ) : pictures ? (
          <Plural
            value={actions.count}
            one="If you leave now, it will not be on the page."
            other="If you leave now, they will not be on the page."
          />
        ) : (
          t`If you leave now, you may lose your last changes.`
        )}
      </Text>
      {error ? (
        <Text role="alert" size="sm">
          {error}
        </Text>
      ) : null}
      {held ? (
        <HeldPageDialogActions {...actions} />
      ) : (
        <LeavePageDialogActions
          isWorking={actions.isWorking}
          onStay={actions.onStay}
          onLeave={onLeave}
        />
      )}
    </Stack>
  );
}
