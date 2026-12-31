import { conflictFixtureState } from "./savedPageConflictFixture";
import type { User } from "$/models/User/User";
import type { DataPageIdentity } from "@/views/DataPageView/DataPageView";

/** Starts a controlled upload in the editor mounted by the picture leave tests. */
export function startPicture({
  key,
  onStored = () => {},
}: Readonly<{ key: string; onStored?: () => void }>): void {
  conflictFixtureState.session!.editor.storage.pictureFiles.uploads.start({
    key,
    file: new Blob(["picture"]),
    dataPageId: "page" as DataPageIdentity["dataPageId"],
    expectedAccountId: "account-a" as User.Id,
    onStored,
  });
}
