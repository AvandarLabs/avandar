import { noop } from "@avandar/utils";
import {
  DEFAULT_THEME,
  NavLink as MantineNavLink,
  useMantineTheme,
} from "@mantine/core";
import { useHover, useMergedRef } from "@mantine/hooks";
import { createLink } from "@tanstack/react-router";
import { forwardRef, useEffect, useMemo, useRef, useState } from "react";
import type {
  MantineColor,
  MantineTheme,
  NavLinkProps as MantineNavLinkProps,
} from "@mantine/core";
import type { LinkComponent, LinkComponentProps } from "@tanstack/react-router";
import type { AnchorHTMLAttributes } from "react";

const DEFAULT_PRIMARY_SHADE =
  typeof DEFAULT_THEME.primaryShade === "object"
    ? DEFAULT_THEME.primaryShade.light
    : DEFAULT_THEME.primaryShade;

type NewMantineNavLinkProps = Omit<
  MantineNavLinkProps &
    Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "onChange" | "style">,
  "href"
> & {
  /** Color of inactive nav links when hovered */
  inactiveHoverColor?: MantineColor;
};

const MantineNavLinkComponent = forwardRef<
  HTMLAnchorElement,
  NewMantineNavLinkProps
>((props, ref): JSX.Element => {
  return <MantineNavLink ref={ref} {...props} />;
});

const MantineRouterNavLink = createLink(MantineNavLinkComponent);

function _getInactiveHoverColorHex({
  inactiveHoverColor,
  theme,
}: {
  inactiveHoverColor: MantineColor | undefined;
  theme: MantineTheme;
}): string | undefined {
  if (!inactiveHoverColor) {
    return undefined;
  }
  const [color, shade] = inactiveHoverColor.split(".");
  if (color && theme.colors[color]) {
    const themeColors = theme.colors[color];
    if (shade) {
      return themeColors[Number(shade)];
    }

    const primaryShade =
      typeof theme.primaryShade === "object"
        ? theme.primaryShade.light
        : theme.primaryShade;
    return themeColors[primaryShade ?? DEFAULT_PRIMARY_SHADE];
  }
  return inactiveHoverColor;
}

/** This is a Mantine NavLink that works with our router. */
// oxlint-disable-next-line react-js/function-component-definition -- typed API
export const NavLink: LinkComponent<typeof MantineRouterNavLink> = (props) => {
  const [isClicked, setIsClicked] = useState(false);
  const { hovered, ref: hoverRef } = useHover();
  const linkRef = useRef<HTMLAnchorElement>(null);
  const mergedRef = useMergedRef(linkRef, hoverRef);
  const theme = useMantineTheme();
  const { onClick, style, inactiveHoverColor, ...rest } = props;

  // Reset click state after animation frame to allow for smooth transition.
  // We need this approach because we can't detect `data-status` changes after
  // a click event if we don't trigger a re-render after the `data-status`
  // gets set.
  useEffect(
    function resetClickedState() {
      if (isClicked) {
        const timer = requestAnimationFrame(() => {
          setIsClicked(false);
        });
        return () => {
          cancelAnimationFrame(timer);
        };
      }
      return noop;
    },
    [isClicked],
  );

  // We need to check both `data-status` and `isClicked` because `data-status`
  // might not update immediately
  const isActive = isClicked || linkRef.current?.dataset?.status === "active";

  // Mantine NavLinks do not provide a way to override the hover color of an
  // inactive link, so we have to do it ourselves using `useHover`,
  // `data-status` and overriding the `style` object.
  const inactiveHoverColorHex = useMemo(() => {
    return _getInactiveHoverColorHex({ inactiveHoverColor, theme });
  }, [inactiveHoverColor, theme]);

  return (
    <MantineRouterNavLink
      ref={mergedRef}
      onClick={(e) => {
        setIsClicked(true);
        onClick?.(e);
      }}
      style={{
        ...style,
        backgroundColor:
          !!inactiveHoverColorHex && hovered && !isActive
            ? inactiveHoverColorHex
            : undefined,
      }}
      {...(rest as Omit<NavLinkProps, "style" | "inactiveHoverColor">)}
    />
  );
};

/** Inputs accepted by nav link. */
export type NavLinkProps = LinkComponentProps<typeof MantineRouterNavLink>;
