import type { AnyRouter } from "@tanstack/react-router";

type SignOutGuard = () => Promise<boolean>;

const activeGuards = new WeakMap<AnyRouter, SignOutGuard>();

function _register(router: AnyRouter, shouldBlock: SignOutGuard): () => void {
  activeGuards.set(router, shouldBlock);
  return () => {
    if (activeGuards.get(router) === shouldBlock) {
      activeGuards.delete(router);
    }
  };
}

async function _shouldBlock(router: AnyRouter): Promise<boolean> {
  return (await activeGuards.get(router)?.()) ?? false;
}

function _hasOpenPage(router: AnyRouter): boolean {
  return activeGuards.has(router);
}

/** Lets workspace sign-out use the open saved page's leave decision. */
export const SavedPageSignOutGuard = {
  /** Lets the saved editor offer its leave choice to the workspace menu. */
  register: _register,
  /** Runs the saved page's leave decision before an explicit sign-out. */
  shouldBlock: _shouldBlock,
  /** Reports whether this router currently has an active saved-page editor. */
  hasOpenPage: _hasOpenPage,
};
