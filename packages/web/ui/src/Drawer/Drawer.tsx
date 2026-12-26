import { Drawer as MantineDrawer, useMantineTheme } from "@mantine/core";
import { clsx } from "clsx";
import classes from "./Drawer.module.css";
import type { DrawerProps as MantineDrawerProps } from "@mantine/core";

type Props = MantineDrawerProps & {
  /**
   * Scope the drawer to render inside a specific element instead of the
   * document body. Accepts a CSS selector string or HTMLElement. When set,
   * the drawer's overlay and inner positioning switch from `fixed` to
   * `absolute` so the drawer is constrained to the boundary element's box.
   *
   * Useful for constraining the drawer to the app's main layout area so it
   * does not cover the side navbar or the chat panel (Aside).
   */
  boundary?: string | HTMLElement;
};

/**
 * Avandar Drawer wrapper around Mantine's Drawer. Applies our theme tokens
 * (surfaces, borders, shadows) and supports scoping the drawer to a parent
 * element via the `boundary` prop.
 */
export function Drawer({
  boundary,
  classNames,
  portalProps,
  ...rest
}: Props): JSX.Element {
  const theme = useMantineTheme();
  const isScoped = boundary !== undefined;
  const callerClassNames =
    typeof classNames === "function"
      ? classNames(theme, rest, undefined)
      : classNames;

  const resolvedClassNames = {
    root: clsx(isScoped && classes.scopedRoot, callerClassNames?.root),
    inner: clsx(isScoped && classes.scopedInner, callerClassNames?.inner),
    overlay: clsx(isScoped && classes.scopedOverlay, callerClassNames?.overlay),
    content: clsx(classes.content, callerClassNames?.content),
    header: clsx(classes.header, callerClassNames?.header),
    body: clsx(classes.body, callerClassNames?.body),
  };

  return (
    <MantineDrawer
      classNames={resolvedClassNames}
      portalProps={
        isScoped ? { ...portalProps, target: boundary } : portalProps
      }
      {...rest}
    />
  );
}
