import { DataPageImage } from "../DataPageImage/DataPageImage";
import css from "./PageCoverPicture.module.css";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ReactNode } from "react";

type Props = { picture: DataPageDocument.HeaderPicture; isOptional?: boolean };

/** Displays the cover above a page title. */
export function PageCoverPicture({
  picture,
  isOptional = true,
}: Props): ReactNode {
  return picture.picture === null ? null : (
    <DataPageImage
      picture={picture.picture}
      alt={picture.alt}
      fit="cover"
      className={css.pageCoverPictureImage}
      isOptional={isOptional}
      isWide
    />
  );
}
