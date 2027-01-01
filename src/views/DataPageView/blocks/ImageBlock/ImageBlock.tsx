import { DataPageImage } from "../DataPageImage/DataPageImage";
import css from "./ImageBlock.module.css";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { CSSProperties, ReactNode } from "react";

type Props = { block: DataPageDocument.ImageBlock };

/** Displays a picture block and its optional caption. */
export function ImageBlock({ block }: Props): ReactNode {
  if (block.picture === null) {
    return null;
  }
  return (
    <figure
      className={css.imageBlock}
      data-page-image=""
      style={
        {
          "--picture-width": block.width ? `${block.width}px` : undefined,
        } as CSSProperties
      }
    >
      <DataPageImage
        picture={block.picture}
        alt={block.alt}
        width={block.width}
        height={block.height}
      />
      {block.caption && (
        <figcaption className={css.imageBlockCaption}>
          {block.caption}
        </figcaption>
      )}
    </figure>
  );
}
