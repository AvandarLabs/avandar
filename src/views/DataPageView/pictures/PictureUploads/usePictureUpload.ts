import { useSyncExternalStore } from "react";
import type { PictureUpload, PictureUploads } from "./PictureUploads";

/** Subscribes a block or header picture to its upload queue entry. */
export function usePictureUpload({
  uploads,
  key,
}: {
  uploads: PictureUploads | undefined;
  key: Parameters<PictureUploads["get"]>[0];
}): PictureUpload | undefined {
  return useSyncExternalStore(
    uploads?.subscribe ??
      (() => {
        return () => {};
      }),
    () => {
      return uploads?.get(key);
    },
    () => {
      return undefined;
    },
  );
}
