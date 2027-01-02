import { MobileHeader } from "@/components/AppShell/MobileHeader/MobileHeader";
import type { AppShellLayoutState } from "@/components/AppShell/useAppShellLayout";
import type { CSSProperties, ReactNode } from "react";

// `-webkit-app-region: drag` is what Electrobun's preload detects on
// mousedown to send `startWindowMove` to native. We render a real <div>
// filling the (otherwise empty) Mantine header rather than passing the
// style to <AppShell.Header style={…}> directly, because Mantine doesn't
// reliably forward `style` as an inline `style="…"` attribute. Electrobun's
// detector specifically looks for the substring in the inline
// attribute (`[style*="app-region"][style*="drag"]`).
const DRAG_REGION_FILL_STYLE: CSSProperties = {
  position: "absolute",
  inset: 0,
  WebkitAppRegion: "drag",
} as CSSProperties;

type Props = {
  layout: AppShellLayoutState;
  title?: string;
};

/** Renders the desktop window drag bar or mobile navigation header. */
export function AppShellHeaderContent({
  layout,
  title,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {layout.isDesktopPlatform && !layout.isMobileViewSize ? (
        <div
          aria-hidden
          className="electrobun-webkit-app-region-drag"
          style={DRAG_REGION_FILL_STYLE}
        />
      ) : null}
      {layout.isMobileViewSize ? (
        <MobileHeader
          isMobileNavbarOpened={layout.isMobileNavbarOpened}
          onToggleMobileNavbar={layout.toggleMobileNavbar}
          title={title}
        />
      ) : null}
    </>
  );
}
