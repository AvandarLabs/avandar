import cx from "clsx";
import css from "./DataPageImage.module.css";
import { DataPageImagePlaceholder } from "./DataPageImagePlaceholder/DataPageImagePlaceholder";
import { usePictureImage } from "./usePictureImage";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { CSSProperties, ReactNode } from "react";

type Props = {
  picture: DataPageDocument.Picture;
  alt: string;
  width?: number;
  height?: number;
  fit?: "contain" | "cover";
  className?: string;
  isOptional?: boolean;
  onMissingClick?: () => void;
};

/**
 * Displays a page picture and its description during failure or offline use.
 */
export function DataPageImage({
  picture,
  alt,
  width,
  height,
  fit = "contain",
  className,
  isOptional = false,
  onMissingClick,
}: Props): ReactNode {
  const { address, isMissing, onError } = usePictureImage(picture);
  const style = {
    "--picture-ratio": width && height ? `${width} / ${height}` : undefined,
    "--picture-width": width ? `${width}px` : undefined,
  } as CSSProperties;
  if (address === undefined || isMissing) {
    return (
      <DataPageImagePlaceholder
        alt={alt}
        className={className}
        style={style}
        isMissing={isMissing}
        isOptional={isOptional}
        onMissingClick={onMissingClick}
      />
    );
  }
  return (
    <img
      data-page-picture=""
      className={cx(css.dataPageImagePicture, className)}
      style={{ ...style, objectFit: fit }}
      src={address}
      alt={alt}
      width={width}
      height={height}
      referrerPolicy="no-referrer"
      onError={onError}
    />
  );
}
