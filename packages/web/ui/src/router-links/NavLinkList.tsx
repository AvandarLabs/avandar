import { Box } from "@mantine/core";
import { buildNavLinkKey } from "./buildNavLinkKey";
import { NavLinkListItem } from "./NavLinkListItem";
import type { NavLinkProps } from "./NavLink";
import type { NavLinkListEntry } from "./NavLinkListItem";
import type { BoxProps, MantineColor } from "@mantine/core";

type Props = {
  links: ReadonlyArray<NavLinkListEntry | undefined>;

  /**
   * Color of active nav links. The hover color will be automatically
   * computed based on this color.
   */
  activeColor?: MantineColor;

  /**
   * Color of inactive nav links when hovered. Defaults one step below the
   * ground every pane sits on, because a hover the same color as the pane
   * is not a hover.
   */
  inactiveHoverColor?: MantineColor;
  gap?: NavLinkProps["py"];
  showRightChevrons?: boolean;
} & Omit<BoxProps, "color">;

/**
 * This is a vertical list of NavLink components, whose props are
 * specified in the `links` prop, that works with our router.
 */
export function NavLinkList({
  links,
  activeColor = "primary.5",
  gap = "sm",
  showRightChevrons = false,
  inactiveHoverColor = "neutral.1",
  ...boxProps
}: Props): JSX.Element {
  return (
    <Box {...boxProps}>
      {links.map((link) => {
        if (!link) {
          return null;
        }
        const itemKey =
          "loadingText" in link
            ? "loading-text"
            : (link.key ?? buildNavLinkKey(link));
        return (
          <NavLinkListItem
            key={itemKey}
            link={link}
            activeColor={activeColor}
            inactiveHoverColor={inactiveHoverColor}
            gap={gap}
            showRightChevrons={showRightChevrons}
          />
        );
      })}
    </Box>
  );
}
