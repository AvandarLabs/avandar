import { useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import { PictureFileInput } from "@/views/DataPageView/pictures/PictureFileInput";
import css from "./HeaderPicture.module.css";
import { HeaderPictureSlot } from "./HeaderPictureSlot/HeaderPictureSlot";
import { useHeaderPicture } from "./useHeaderPicture";
import type { HeaderPicturePart } from "./useHeaderPicture";
import type { ReactNode } from "react";

type Props = { part: HeaderPicturePart; mode: "add" | "slot" };

/** Displays a header picture and its author controls. */
export function HeaderPicture({ part, mode }: Props): ReactNode {
  const { t } = useLingui();
  const controls = useHeaderPicture({
    part,
    announceProgress: mode === "slot",
  });
  const { value, upload, editable, isReadOnly } = controls;
  const hasSlot = value !== undefined || upload !== undefined;
  if (
    (mode === "add" ? hasSlot : !hasSlot) ||
    (isReadOnly && !value?.picture)
  ) {
    return null;
  }
  return (
    <>
      {editable ? (
        <PictureFileInput
          headerPart={part}
          inputRef={controls.inputRef}
          onFile={controls.onFile}
        />
      ) : null}
      {hasSlot ? (
        <HeaderPictureSlot part={part} controls={controls} />
      ) : editable ? (
        <Button
          className={css.headerPictureAdd}
          data-add-header-picture=""
          variant="subtle"
          color="neutral"
          size="compact-sm"
          leftSection={<IconPlus size={14} aria-hidden />}
          onClick={controls.onChoose}
          disabled={controls.unavailable !== undefined}
        >
          {part === "cover" ? t`Add a cover picture` : t`Add a logo`}
        </Button>
      ) : null}
    </>
  );
}
