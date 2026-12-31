import { useSyncExternalStore } from "react";
import type { PictureUpload, PictureUploads } from "./PictureUploads";

/** Subscribes a picture control to the queue entry for its block or header slot. */
export function usePictureUpload({
  uploads,
  key,
}: {
  uploads: PictureUploads | undefined;
  key: string;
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
