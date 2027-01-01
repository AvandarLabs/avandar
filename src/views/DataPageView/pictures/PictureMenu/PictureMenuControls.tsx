import { Trans } from "@lingui/react/macro";
import { Button, Stack, Text } from "@mantine/core";
import { PictureMenuFields } from "./PictureMenuFields";
import type { ComponentProps, ReactNode } from "react";

type Props = ComponentProps<typeof PictureMenuFields> & {
  unavailable?: "workspace" | "desktop";
  onChoose: () => void;
  onRemove: () => void;
};

/** Places the edit fields between PictureMenu's replace and remove actions. */
export function PictureMenuControls({
  unavailable,
  onChoose,
  onRemove,
  ...fields
}: Props): ReactNode {
  return (
    <Stack gap="sm">
      <Button
        variant="default"
        fullWidth
        disabled={unavailable !== undefined}
        onClick={onChoose}
      >
        <Trans>Choose another picture</Trans>
      </Button>
      {unavailable ? (
        <Text size="sm">
          {unavailable === "desktop" ? (
            <Trans>
              Add pictures in your browser. They show up here as descriptions.
            </Trans>
          ) : (
            <Trans>
              Pictures can be added once the page is saved in a workspace.
            </Trans>
          )}
        </Text>
      ) : null}
      <PictureMenuFields {...fields} />
      <Button variant="subtle" color="danger" onClick={onRemove}>
        <Trans>Remove</Trans>
      </Button>
    </Stack>
  );
}
