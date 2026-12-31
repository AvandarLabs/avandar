import { useLingui } from "@lingui/react/macro";
import { Textarea, TextInput } from "@mantine/core";
import { useCallback } from "react";
import type { ReactNode } from "react";

type Props = {
  alt: string | undefined;
  caption?: string;
  onAlt: (value: string) => void;
  onCaption?: (value: string) => void;
};

/** Gives PictureMenu its description and optional caption fields. */
export function PictureMenuFields({
  alt,
  caption,
  onAlt,
  onCaption,
}: Props): ReactNode {
  const { t } = useLingui();
  const focusDescription = useCallback(
    (element: HTMLTextAreaElement | null) => {
      element?.focus();
    },
    [],
  );
  return (
    <>
      <Textarea
        ref={focusDescription}
        label={t`Describe it for people who cannot see it`}
        placeholder={t`What the picture shows`}
        minRows={2}
        maxRows={5}
        autosize
        value={alt ?? ""}
        onChange={(event) => {
          onAlt(event.currentTarget.value);
        }}
      />
      {onCaption ? (
        <TextInput
          label={t`Text under the picture`}
          value={caption}
          onChange={(event) => {
            onCaption(event.currentTarget.value);
          }}
        />
      ) : null}
    </>
  );
}
