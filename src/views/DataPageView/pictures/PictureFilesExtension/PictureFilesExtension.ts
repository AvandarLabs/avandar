import { Extension } from "@tiptap/core";
import { createPictureUploads } from "@/views/DataPageView/pictures/PictureUploads/PictureUploads";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { PictureUploads } from "@/views/DataPageView/pictures/PictureUploads/PictureUploads";

type PictureFilesStorage = { uploads: PictureUploads; dataPageId: DataPage.Id | undefined; expectedAccountId: User.Id | undefined; pendingAdditions: Set<string> };

declare module "@tiptap/core" {
  interface Storage {
    pictureFiles: PictureFilesStorage;
  }
}

/** Holds the page's picture uploads for its editor and picture controls. */
export const PictureFilesExtension = Extension.create<never, PictureFilesStorage>({
  name: "pictureFiles",
  addStorage() {
    return { uploads: createPictureUploads(), dataPageId: undefined, expectedAccountId: undefined, pendingAdditions: new Set<string>() };
  },
  onDestroy() { this.storage.uploads.destroy(); },
});
