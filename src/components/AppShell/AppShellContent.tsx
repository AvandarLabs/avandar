import { AppShell as MantineAppShell } from "@mantine/core";
import css from "@/components/AppShell/AppShell.module.css";
import { AppShellHeaderContent } from "@/components/AppShell/AppShellHeaderContent";
import { AppShellMainSlots } from "@/components/AppShell/AppShellMainSlots";
import { AppShellSpotlight } from "@/components/AppShell/AppShellSpotlight";
import { Navbar } from "@/components/AppShell/Navbar/Navbar";
import { useAppShellLayout } from "@/components/AppShell/useAppShellLayout";
import { BackgroundJobsReattacher } from "@/components/BackgroundJobsReattacher/BackgroundJobsReattacher";
import { JobProgressPanel } from "@/components/JobProgressPanel/JobProgressPanel";
import { ANIMATION_DURATION_MS } from "@/config/Theme/AnimationTheme/AnimationTheme";
import type { AppShellProps } from "@/components/AppShell/AppShell.types";

const SHELL_CLASS_NAMES = {
  navbar: css.navbar,
  root: css.root,
  main: css.main,
  aside: css.aside,
};

type Props = AppShellProps;

/**
 * The main app shell component.
 * The main content defaults to just being an `<Outlet />` component so it
 * can be used as a layout in the router.
 */
export function AppShellContent(props: Props): JSX.Element {
  const showChatPanel = props.showChatPanel ?? true;
  const layout = useAppShellLayout(showChatPanel);

  return (
    <>
      <MantineAppShell
        layout="default"
        header={{ height: layout.headerHeight }}
        mod={{ "chat-fused": layout.isChatFusedToSlate }}
        classNames={SHELL_CLASS_NAMES}
        navbar={layout.navbarConfig}
        aside={layout.asideConfig}
        padding="md"
        transitionDuration={ANIMATION_DURATION_MS.normal}
      >
        <MantineAppShell.Header bg="neutral" withBorder={false}>
          <AppShellHeaderContent layout={layout} title={props.title} />
        </MantineAppShell.Header>
        <MantineAppShell.Navbar withBorder={false} style={layout.navbarStyle}>
          <Navbar
            isMobileNavbarOpened={layout.isMobileNavbarOpened}
            onToggleMobileNavbar={layout.toggleMobileNavbar}
            title={props.title}
            profileLink={props.profileLink}
            navbarLinks={props.navbarLinks}
            utilityLinks={props.utilityLinks ?? []}
            currentWorkspace={props.currentWorkspace}
          />
        </MantineAppShell.Navbar>
        <AppShellMainSlots layout={layout} showChatPanel={showChatPanel}>
          {props.children}
        </AppShellMainSlots>
      </MantineAppShell>
      <AppShellSpotlight actions={props.spotlightActions ?? []} />
      <BackgroundJobsReattacher />
      <JobProgressPanel />
    </>
  );
}
