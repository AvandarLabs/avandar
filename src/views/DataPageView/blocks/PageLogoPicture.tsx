import { DataPageImage } from "./DataPageImage/DataPageImage";
import css from "./DataPageImage/DataPageImage.module.css";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ReactNode } from "react";

type Props = { picture: DataPageDocument.HeaderPicture; isOptional?: boolean };

/** Displays the logo above a page title. */
export function PageLogoPicture({
  picture,
  isOptional = true,
}: Props): ReactNode {
  return picture.picture === null ? null : (
    <DataPageImage
      picture={picture.picture}
      alt={picture.alt}
      className={css.dataPageImageLogo}
      isOptional={isOptional}
    />
  );
}
