import { mantineColorVar } from "@avandar/ui";
import { Group, Title } from "@mantine/core";
import { FeedbackButton } from "@/components/buttons/FeedbackButton/FeedbackButton";
import { ChatAsideToggle } from "@/components/ChatPanel/ChatAsideToggle/ChatAsideToggle";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { NavbarSidebarToggle } from "@/components/layouts/AppSlate/AppToolbar/NavbarSidebarToggle/NavbarSidebarToggle";
import { OfflineIndicator } from "@/components/offline/OfflineIndicator/OfflineIndicator";
import { FeatureFlag, isFlagEnabled } from "@/config/FeatureFlagConfig";
import { APP_CHROME_Z_INDEX } from "@/config/Theme";
import css from "./AppToolbar.module.css";
import type { CSSProperties, ReactNode } from "react";

type Props = {
  children?: ReactNode;
  floatingToolbar?: boolean;
  title?: string;
};

function _getToolbarStyle(floatingToolbar: boolean): CSSProperties {
  return floatingToolbar
    ? {
        position: "absolute",
        zIndex: APP_CHROME_Z_INDEX,
        top: 0,
        left: 0,
        width: "fit-content",
      }
    : {
        width: "100%",
        position: "relative",
        borderBottom: `1px solid ${mantineColorVar("neutral.2")}`,
      };
}

/** Renders app toolbar. */
export function AppToolbar({
  children,
  floatingToolbar = false,
  title,
}: Props): JSX.Element {
  const { isAvailable: isChatPanelAvailable } =
    ChatPanelStateManager.useState();

  return (
    <Group
      className={floatingToolbar ? undefined : css.appToolbarBar}
      px="xxs"
      py="xxs"
      // A floating toolbar overlays the view rather than banding across it, so
      // it stays transparent and lets the surface behind it show through.
      bg={floatingToolbar ? "transparent" : "white"}
      style={_getToolbarStyle(floatingToolbar)}
    >
      <NavbarSidebarToggle />
      {title ? (
        <Title order={2} size="sm" fw={500}>
          {title}
        </Title>
      ) : null}
      <Group ml="auto" mr="xxs" gap="sm" wrap="nowrap">
        {children}
        <OfflineIndicator />
        {isFlagEnabled(FeatureFlag.EnableUserFeedback) ? (
          <FeedbackButton />
        ) : null}
        {isChatPanelAvailable ? <ChatAsideToggle /> : null}
      </Group>
    </Group>
  );
}
