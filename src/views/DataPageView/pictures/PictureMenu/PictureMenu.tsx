import { Trans, useLingui } from "@lingui/react/macro";
import {
  Button,
  Popover,
  Stack,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import { useCallback } from "react";
import type { ReactNode } from "react";

type Props = {
  unavailable?: "workspace" | "desktop";
  opened: boolean;
  onClose: () => void;
  onChoose: () => void;
  onRemove: () => void;
  alt: string;
  caption?: string;
  onAlt: (value: string) => void;
  onCaption?: (value: string) => void;
  children: ReactNode;
};

/** Provides the edits available for a picture already on a page. */
export function PictureMenu({
  unavailable,
  opened,
  onClose,
  onChoose,
  onRemove,
  alt,
  caption,
  onAlt,
  onCaption,
  children,
}: Props): ReactNode {
  const { t } = useLingui();
  const focusDescription = useCallback(
    (element: HTMLTextAreaElement | null) => {
      element?.focus();
    },
    [],
  );
  return (
    <Popover
      opened={opened}
      onChange={(value) => {
        if (!value) {
          onClose();
        }
      }}
      position="bottom-start"
      width={300}
      shadow="md"
      withinPortal
    >
      <Popover.Target>{children}</Popover.Target>
      <Popover.Dropdown
        data-picture-menu
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            onClose();
            const trigger = event.currentTarget.getAttribute("aria-labelledby");
            if (trigger) {
              document.getElementById(trigger)?.focus();
            }
          }
        }}
      >
        <Stack gap="sm">
          <Button
            variant="default"
            fullWidth
            disabled={unavailable !== undefined}
            onClick={onChoose}
          >
            <Trans>Choose another picture</Trans>
          </Button>
          {unavailable && (
            <Text size="sm">
              {unavailable === "desktop" ? (
                <Trans>
                  Add pictures in your browser. They show up here as
                  descriptions.
                </Trans>
              ) : (
                <Trans>
                  Pictures can be added once the page is saved in a workspace.
                </Trans>
              )}
            </Text>
          )}
          <Textarea
            ref={focusDescription}
            label={t`Describe it for people who cannot see it`}
            placeholder={t`What the picture shows`}
            minRows={2}
            maxRows={5}
            autosize
            value={alt}
            onChange={(event) => {
              onAlt(event.currentTarget.value);
            }}
          />
          {onCaption && (
            <TextInput
              label={t`Text under the picture`}
              value={caption}
              onChange={(event) => {
                onCaption(event.currentTarget.value);
              }}
            />
          )}
          <Button variant="subtle" color="danger" onClick={onRemove}>
            <Trans>Remove</Trans>
          </Button>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}
