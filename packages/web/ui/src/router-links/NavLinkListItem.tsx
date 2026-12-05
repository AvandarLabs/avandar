import { Text } from "@mantine/core";
import { IconChevronRight } from "@tabler/icons-react";
import { clsx } from "clsx";
import { TruncatedText } from "../text/TruncatedText";
import { NavLink } from "./NavLink";
import css from "./NavLinkList.module.css";
import type { NavLinkProps } from "./NavLink";
import type { MantineColor } from "@mantine/core";
import type { Key, ReactNode } from "react";

/**
 * One item rendered inside `NavLinkList`: either a keyed `NavLink` descriptor
 * or a styled loading placeholder row.
 */
export type NavLinkListEntry =
  | (NavLinkProps & { key: Key })
  | { loadingText: ReactNode; style: NavLinkProps["style"] };

type Props = {
  link: NavLinkListEntry;
  activeColor: MantineColor;
  inactiveHoverColor: MantineColor;
  gap: NavLinkProps["py"];
  showRightChevrons: boolean;
};

/** Renders a single link or loading placeholder row inside `NavLinkList`. */
export function NavLinkListItem({
  link,
  activeColor,
  inactiveHoverColor,
  gap,
  showRightChevrons,
}: Props): JSX.Element {
  if ("loadingText" in link) {
    return <Text style={link.style}>{link.loadingText}</Text>;
  }

  const { label, className, key: _key, ...restOfLinkProps } = link;
  const navLinkClassName = clsx(
    css.navLink,
    "transition-colors",
    "[&:not(.active)]:text-neutral-700",
    "[&:not(.active)]:hover:text-black",
    className,
  );

  return (
    <NavLink
      {...restOfLinkProps}
      className={navLinkClassName}
      variant="filled"
      color={activeColor}
      inactiveHoverColor={inactiveHoverColor}
      rightSection={
        showRightChevrons ? <IconChevronRight size={16} stroke={0.5} /> : null
      }
      py={gap}
      label={
        typeof label === "string" ? (
          <TruncatedText withFullTextTooltip fw={500} size="sm">
            {label}
          </TruncatedText>
        ) : (
          label
        )
      }
    />
  );
}
