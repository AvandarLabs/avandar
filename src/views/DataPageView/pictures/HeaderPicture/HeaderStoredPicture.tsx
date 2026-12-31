import { DataPageImage } from "@/views/DataPageView/blocks/DataPageImage/DataPageImage";
import { PictureChangeMenu } from "@/views/DataPageView/pictures/PictureMenu/PictureChangeMenu";
import css from "./HeaderPicture.module.css";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { HeaderPicturePart, useHeaderPicture } from "./useHeaderPicture";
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
    <div className={css.frame}>
      <DataPageImage
        picture={picture}
        alt={alt}
        fit={part === "cover" ? "cover" : "contain"}
        className={css.picture}
        isOptional={controls.isReadOnly}
        onMissingClick={
          controls.editable && controls.unavailable === undefined
            ? controls.onChoose
            : undefined
        }
      />
      {controls.editable ? (
        <PictureChangeMenu
          className={css.change}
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
