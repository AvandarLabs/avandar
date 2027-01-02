import { webSaveErrorMessage } from "$/copy/webSaveErrorMessage";
import { ApplyOnServer } from "$/RdbCrudClient/ApplyOnServer/ApplyOnServer";
import { AppUpdateWait } from "@/lib/offline/AppUpdateWait/AppUpdateWait";

/**
 * Gives web saves their translated messages and the check for a newer version
 * of the app. Call it when the page starts, before the first save.
 */
export function configureWebSaves(): void {
  ApplyOnServer.configure({
    getMessage: webSaveErrorMessage,
    checkForUpdate: () => {
      void AppUpdateWait.checkForUpdate();
    },
  });
}
