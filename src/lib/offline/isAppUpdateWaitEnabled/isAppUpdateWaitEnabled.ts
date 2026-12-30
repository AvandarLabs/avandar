import { isDesktop } from "$/platform/isDesktop";
import { isElectrobunPage } from "$/platform/isElectrobunPage/isElectrobunPage";

/** Whether this page can wait for a newer web app after a release. */
export function isAppUpdateWaitEnabled(): boolean {
  return !import.meta.env.DEV && !isDesktop() && !isElectrobunPage();
}
