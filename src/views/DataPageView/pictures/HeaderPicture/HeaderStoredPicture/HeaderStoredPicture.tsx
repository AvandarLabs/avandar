import { DataPageImage } from "@/views/DataPageView/blocks/DataPageImage/DataPageImage";
import { PictureChangeMenu } from "@/views/DataPageView/pictures/PictureMenu/PictureChangeMenu";
import css from "./HeaderStoredPicture.module.css";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { HeaderPicturePart, useHeaderPicture } from "../useHeaderPicture";
import type { ReactNode } from "react";

type Props = {
  part: HeaderPicturePart;
  controls: ReturnType<typeof useHeaderPicture>;
  picture: DataPageDocument.Picture;
  alt: string;
};

/** Shows a filled HeaderPictureSlot with the picture's own editing menu. */
export function HeaderStoredPicture({
  part,
  controls,
  picture,
  alt,
}: Props): ReactNode {
  return (
    <div className={css.headerStoredPictureFrame} data-header-stored-picture="">
      <DataPageImage
        picture={picture}
        alt={alt}
        fit={part === "cover" ? "cover" : "contain"}
        className={
          part === "cover"
            ? css.headerStoredPictureCover
            : css.headerStoredPictureLogo
        }
        isOptional={controls.isReadOnly}
        onMissingClick={
          controls.editable && controls.unavailable === undefined
            ? controls.onChoose
            : undefined
        }
      />
      {controls.editable ? (
        <PictureChangeMenu
          className={css.headerStoredPictureChange}
          unavailable={controls.unavailable}
          opened={controls.opened}
          onOpen={controls.onOpen}
          onClose={controls.onClose}
          onChoose={controls.onChoose}
          onRemove={controls.onRemove}
          alt={alt}
          onAlt={controls.onAlt}
        />
      ) : null}
    </div>
  );
}
