import { useToggleBoolean } from "@avandar/hooks";
import { useHotkeys } from "@mantine/hooks";
import { AppShellStateManager } from "@/components/AppShell/AppShellStateManager";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { HEADER_DESKTOP_TITLEBAR_HEIGHT } from "@/components/layouts/AppSlate/AppSlate";
import { APP_CHAT_ASIDE_Z_INDEX, APP_CHROME_Z_INDEX } from "@/config/Theme";
import { usePlatformInfo } from "@/hooks/usePlatformInfo/usePlatformInfo";
import { useIsMobileSize } from "@/lib/hooks/ui/useIsMobileSize";
import type { CSSProperties } from "react";

const HEADER_MOBILE_DEFAULT_HEIGHT = 42;

/**
 * How far Main is pushed down on mobile to clear the mobile header. Main
 * publishes it as `--ava-shell-main-offset-top` so a full-height child (the
 * slate) can subtract it rather than running off the bottom of the screen.
 */
const MAIN_MOBILE_OFFSET_TOP_PX = 30;
const ASIDE_COMPOSER_WIDTH = "min(64vw, 960px)";

/**
 * Mantine `useHotkeys` skips INPUT/TEXTAREA/SELECT by default. Omit TEXTAREA so
 * app chrome shortcuts (chat toggle, navbar toggle) still work in the composer.
 */
const APP_SHELL_HOTKEY_TAGS_TO_IGNORE = ["INPUT", "SELECT"] as const;

const NAVBAR_DEFAULT_WIDTH = 220;
const ASIDE_DEFAULT_WIDTH = 380;

type ShellSlotProps = {
  headerHeight: number;
  mainOffsetTopPx: number;
  navbarConfig: {
    width: number;
    breakpoint: string;
    collapsed: { mobile: boolean; desktop: boolean };
  };
  asideConfig: {
    width: number;
    breakpoint: string;
    collapsed: { mobile: boolean; desktop: boolean };
  };
  navbarStyle: CSSProperties | undefined;
  mainStyle: CSSProperties;
  asideStyle: CSSProperties;
};

/** Public type for app shell layout state. */
export type AppShellLayoutState = ShellSlotProps & {
  isDesktopPlatform: boolean;
  isMobileViewSize: boolean;
  isMobileNavbarOpened: boolean;
  toggleMobileNavbar: () => void;
  isChatPanelAvailable: boolean;
  isChatComposerOpen: boolean;
  isChatFusedToSlate: boolean;
  collapseComposer: () => void;
};

function _buildSlotStyles({
  isMobileViewSize,
  isChatComposerOpen,
}: {
  isMobileViewSize: boolean;
  isChatComposerOpen: boolean;
}): Pick<
  ShellSlotProps,
  "mainOffsetTopPx" | "navbarStyle" | "mainStyle" | "asideStyle"
> {
  const mainOffsetTopPx = isMobileViewSize ? MAIN_MOBILE_OFFSET_TOP_PX : 0;
  return {
    mainOffsetTopPx,
    navbarStyle: isMobileViewSize
      ? { zIndex: APP_CHROME_Z_INDEX, marginTop: -40, height: "100%" }
      : undefined,
    mainStyle: {
      "--ava-shell-main-offset-top": `${mainOffsetTopPx}px`,
      // Mantine's own minimum is a full viewport, which the offset above
      // would push past the bottom edge and make the page scroll.
      minHeight: "calc(100dvh - var(--ava-shell-main-offset-top))",
    } as CSSProperties,
    asideStyle: isChatComposerOpen
      ? { width: ASIDE_COMPOSER_WIDTH, zIndex: APP_CHROME_Z_INDEX + 1 }
      : { zIndex: APP_CHAT_ASIDE_Z_INDEX },
  };
}

type BuildShellSlotPropsParams = {
  isMobileViewSize: boolean;
  isDesktopPlatform: boolean;
  isMobileNavbarOpened: boolean;
  isNavbarSidebarCollapsed: boolean;
  isChatPanelOpen: boolean;
  isChatComposerOpen: boolean;
};

function _buildShellSlotProps(
  params: BuildShellSlotPropsParams,
): ShellSlotProps {
  const headerHeight = params.isMobileViewSize
    ? HEADER_MOBILE_DEFAULT_HEIGHT
    : params.isDesktopPlatform
      ? HEADER_DESKTOP_TITLEBAR_HEIGHT
      : 0;
  return {
    headerHeight,
    navbarConfig: {
      width: NAVBAR_DEFAULT_WIDTH,
      breakpoint: "sm",
      collapsed: {
        mobile: !params.isMobileNavbarOpened,
        desktop: params.isNavbarSidebarCollapsed,
      },
    },
    asideConfig: {
      width: ASIDE_DEFAULT_WIDTH,
      breakpoint: "sm",
      collapsed: { mobile: true, desktop: !params.isChatPanelOpen },
    },
    ..._buildSlotStyles({
      isMobileViewSize: params.isMobileViewSize,
      isChatComposerOpen: params.isChatComposerOpen,
    }),
  };
}

/** Coordinates AppShell chrome state, hotkeys, and responsive slot styles. */
export function useAppShellLayout(showChatPanel: boolean): AppShellLayoutState {
  const { isNavbarSidebarCollapsed } = AppShellStateManager.useState();
  const appShellDispatch = AppShellStateManager.useDispatch();
  const {
    isOpen: isChatPanelOpen,
    isAvailable: isChatPanelAvailable,
    layout: chatPanelLayout,
  } = ChatPanelStateManager.useState();
  const chatPanelDispatch = ChatPanelStateManager.useDispatch();
  const [isMobileNavbarOpened, toggleMobileNavbar] = useToggleBoolean(false);
  const isMobileViewSize = useIsMobileSize() ?? false;
  const isDesktopPlatform = usePlatformInfo() === "desktop";

  // We use mod+/ instead of mod+J because Chrome and Firefox both bind
  // mod+J to the Downloads window at the browser/OS layer and the keydown
  // never reaches the page.
  useHotkeys(
    [
      ["mod+/", chatPanelDispatch.toggle],
      ["mod+.", appShellDispatch.toggleNavbarSidebar],
    ],
    [...APP_SHELL_HOTKEY_TAGS_TO_IGNORE],
  );

  const isChatComposerOpen = isChatPanelOpen && chatPanelLayout === "composer";
  const slotProps = _buildShellSlotProps({
    isMobileViewSize,
    isDesktopPlatform,
    isMobileNavbarOpened,
    isNavbarSidebarCollapsed,
    isChatPanelOpen,
    isChatComposerOpen,
  });
  return {
    ...slotProps,
    isDesktopPlatform,
    isMobileViewSize,
    isMobileNavbarOpened,
    toggleMobileNavbar,
    isChatPanelAvailable,
    isChatComposerOpen,
    // While chat is open beside the slate, the two are fused into one surface.
    isChatFusedToSlate:
      isChatPanelOpen &&
      showChatPanel &&
      isChatPanelAvailable &&
      !isMobileViewSize,
    collapseComposer: chatPanelDispatch.collapseComposer,
  };
}
