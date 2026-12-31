import { useLingui } from "@lingui/react/macro";
import { skipToken, useQuery } from "@tanstack/react-query";
import cx from "clsx";
import { useContext, useEffect, useState } from "react";
import { useIsOnline } from "@/lib/hooks/browser/useIsOnline/useIsOnline";
import { DataPagePictureSourceContext } from "@/views/DataPageView/pictures/DataPagePictureSourceContext";
import css from "./DataPageImage.module.css";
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

function useObjectAddress(file: Blob | undefined): string | undefined {
  const [entry, setEntry] = useState<{ file: Blob; address: string }>();
  useEffect(() => {
    if (file === undefined) {
      setEntry(undefined);
      return undefined;
    }
    const address = URL.createObjectURL(file);
    setEntry({ file, address });
    return () => {
      URL.revokeObjectURL(address);
    };
  }, [file]);
  return entry?.file === file ? entry?.address : undefined;
}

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
  const { t } = useLingui();
  const source = useContext(DataPagePictureSourceContext);
  const isOnline = useIsOnline();
  const fileId = "fileId" in picture ? picture.fileId : undefined;
  const { data, isError, fetchStatus } = useQuery({
    queryKey: ["data-page-picture", source?.id, fileId],
    queryFn:
      fileId !== undefined && source !== undefined
        ? () => {
            return source.load(fileId);
          }
        : skipToken,
    staleTime: Infinity,
    retry: 1,
    meta: { persist: false },
  });
  const blobAddress = useObjectAddress(data);
  const address = "url" in picture ? picture.url : blobAddress;
  const [failure, setFailure] = useState({ address, hasFailed: false });
  if (failure.address !== address) {
    setFailure({ address, hasFailed: false });
  }
  const isMissing =
    (failure.address === address && failure.hasFailed) ||
    isError ||
    (fileId !== undefined && address === undefined && !isOnline) ||
    fetchStatus === "paused" ||
    (fileId !== undefined && source === undefined);
  const style = {
    "--picture-ratio": width && height ? `${width} / ${height}` : undefined,
    "--picture-width": width ? `${width}px` : undefined,
  } as CSSProperties;
  const hasDescription = alt.trim() !== "";
  if (isMissing && !hasDescription && isOptional) {
    return null;
  }
  if (address === undefined || isMissing) {
    const text = hasDescription ? alt : t`Picture without a description`;
    if (isMissing && !hasDescription && onMissingClick) {
      return (
        <button
          type="button"
          data-page-picture-placeholder=""
          className={cx(css.dataPageImagePlace, className)}
          style={style}
          onClick={onMissingClick}
        >
          {text}
        </button>
      );
    }
    return (
      <div
        data-page-picture-placeholder=""
        className={cx(css.dataPageImagePlace, className)}
        style={style}
        aria-busy={!isMissing}
        role={isMissing ? "img" : undefined}
        aria-label={isMissing ? text : undefined}
      >
        {isMissing ? text : null}
      </div>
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
      onError={() => {
        setFailure({ address, hasFailed: true });
      }}
    />
  );
}
