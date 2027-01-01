import type { ReactNode, RefObject } from "react";

type Props = {
  inputRef: RefObject<HTMLInputElement | null>;
  onFile: (file: File) => void;
  headerPart?: "cover" | "logo";
};

/** Lets picture controls choose the same image formats and reselect a file. */
export function PictureFileInput({
  inputRef,
  onFile,
  headerPart,
}: Props): ReactNode {
  return (
    <input
      data-header-picture-input={headerPart}
      ref={inputRef}
      type="file"
      accept="image/png,image/jpeg,image/webp"
      hidden
      onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (file) {
          onFile(file);
        }
      }}
    />
  );
}
