import { PictureFileInput } from "@/views/DataPageView/pictures/PictureFileInput";
import { HeaderPictureSlot } from "./HeaderPictureSlot/HeaderPictureSlot";
import { useHeaderPicture } from "./useHeaderPicture";
import type { HeaderPicturePart } from "./useHeaderPicture";
import type { ReactNode } from "react";

/** Displays a header picture and its author controls. */
export function HeaderPicture({
  part,
}: {
  part: HeaderPicturePart;
}): ReactNode {
  const controls = useHeaderPicture({ part, announceProgress: true });
  const { value, upload, editable, isReadOnly } = controls;
  if (
    (value === undefined && upload === undefined) ||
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
      <HeaderPictureSlot part={part} controls={controls} />
    </>
  );
}
