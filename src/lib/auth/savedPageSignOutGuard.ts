import type { AnyRouter } from "@tanstack/react-router";

type SignOutGuard = () => Promise<boolean>;

const activeGuards = new WeakMap<AnyRouter, SignOutGuard>();

/** Lets the active saved editor offer its leave choice to the workspace menu. */
export function registerSavedPageSignOutGuard(
  router: AnyRouter,
  shouldBlock: SignOutGuard,
): () => void {
  activeGuards.set(router, shouldBlock);
  return () => {
    if (activeGuards.get(router) === shouldBlock) {
      activeGuards.delete(router);
    }
  };
}

/** Runs the saved page's leave decision before an explicit sign-out. */
export async function shouldBlockSavedPageSignOut(
  router: AnyRouter,
): Promise<boolean> {
  return (await activeGuards.get(router)?.()) ?? false;
}

/** Reports whether this router currently has an active saved-page editor. */
export function hasOpenSavedPage(router: AnyRouter): boolean {
  return activeGuards.has(router);
}
