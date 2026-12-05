import type { Workspace } from "$/models/Workspace/Workspace";
import type { AppLink } from "@/config/AppLinks/AppLinks";
import type { NavbarLink } from "@/config/NavbarLinks/NavbarLinks";
import type {
  SpotlightActionData,
  SpotlightActionGroupData,
} from "@mantine/spotlight";
import type { ReactNode } from "react";

/** Shared props for the root AppShell wrapper and its inner layout. */
export type AppShellProps = {
  /**
   * The main content of the app shell.
   * Defaults to `<Outlet />` so it can be used in a router.
   */
  children?: ReactNode;
  title?: string;
  defaultNavbarWidth?: number;
  spotlightActions?: Array<SpotlightActionData | SpotlightActionGroupData>;
  profileLink?: AppLink;
  /** Core navbar links, listed at the top of the navbar */
  navbarLinks: readonly NavbarLink[];
  /** Utility links go on the bottom of the navbar */
  utilityLinks?: readonly NavbarLink[];
  currentWorkspace?: Workspace.WithSubscription;
  /** When false, the Aside slot stays empty (e.g. no-workspace routes). */
  showChatPanel?: boolean;
};

/**
 * DOM id on the AppShell's main content area. Components that need to scope
 * an overlay (drawer, popover, etc.) to the slate, without covering
 * the side navbar or the chat panel Aside, can target this element.
 */
export const APP_SHELL_MAIN_ID = "ava-app-shell-main";
