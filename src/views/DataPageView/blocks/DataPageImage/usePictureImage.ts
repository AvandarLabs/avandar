import { skipToken, useQuery } from "@tanstack/react-query";
import { useContext, useEffect, useState } from "react";
import { useIsOnline } from "@/lib/hooks/browser/useIsOnline/useIsOnline";
import { DataPagePictureSourceContext } from "@/views/DataPageView/pictures/DataPagePictureSourceContext";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";

type PictureSource = { address: string | undefined; isUnavailable: boolean };
type PictureImage = {
  address: string | undefined;
  isMissing: boolean;
  onError: () => void;
};

function useObjectAddress(file: Blob | undefined): string | undefined {
  const [entry, setEntry] = useState<{ file: Blob; address: string }>();
  const managePictureObjectUrl = () => {
    if (file === undefined) {
      setEntry(undefined);
      return undefined;
    }
    const address = URL.createObjectURL(file);
    setEntry({ file, address });
    return () => {
      URL.revokeObjectURL(address);
    };
  };
  useEffect(managePictureObjectUrl, [file]);
  return entry?.file === file ? entry?.address : undefined;
}

function usePictureSource(picture: DataPageDocument.Picture): PictureSource {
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
  return {
    address,
    isUnavailable:
      isError ||
      (fileId !== undefined && address === undefined && !isOnline) ||
      fetchStatus === "paused" ||
      (fileId !== undefined && source === undefined),
  };
}

/** Tracks the address and load state that DataPageImage uses for a picture. */
export function usePictureImage(
  picture: DataPageDocument.Picture,
): PictureImage {
  const { address, isUnavailable } = usePictureSource(picture);
  const [failure, setFailure] = useState({ address, hasFailed: false });
  if (failure.address !== address) {
    setFailure({ address, hasFailed: false });
  }
  return {
    address,
    isMissing:
      isUnavailable || (failure.address === address && failure.hasFailed),
    onError: () => {
      setFailure({ address, hasFailed: true });
    },
  };
}
