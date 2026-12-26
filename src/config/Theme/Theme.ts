import {
  createTheme,
  DEFAULT_THEME,
  defaultVariantColorsResolver,
  V9_DEFAULT_COLORS,
} from "@mantine/core";
import {
  AVANDAR_BLUE_SHADES,
  NEUTRAL_SHADES,
  PRIMARY_COLOR_LIGHT_SHADE,
} from "../../../shared/config/Theme";
import { AnimationTheme } from "./AnimationTheme/AnimationTheme";
import { BorderTheme } from "./BorderTheme";
import { ElevationTheme } from "./ElevationTheme";
import { OverlayTheme } from "./OverlayTheme";
import {
  APP_CHROME_Z_INDEX,
  APP_SLATE_Z_INDEX,
  FLOATING_PANEL_Z_INDEX,
  MODAL_ROOT_Z_INDEX,
  NOTIFICATIONS_Z_INDEX,
  POPOVER_Z_INDEX,
} from "./Theme.constants";
import { THEME_COLOR_SHADES } from "./ThemeColors.constants";
import { THEME_COMPONENTS } from "./ThemeComponents";
import type {
  MantineTheme,
  VariantColorResolverResult,
  VariantColorsResolverInput,
} from "@mantine/core";

function avandarVariantColorResolver(
  input: VariantColorsResolverInput,
): VariantColorResolverResult {
  const resolved = defaultVariantColorsResolver(input);
  const { variant, color, theme } = input;
  const paletteColor = color ?? theme.primaryColor;
  const shades = theme.colors[paletteColor] ?? theme.colors.primary;

  if (variant === "outline") {
    return {
      background: "transparent",
      hover: shades[0],
      color: shades[7],
      border: `1px solid ${shades[4]}`,
    };
  }

  if (variant === "subtle") {
    return {
      background: "transparent",
      hover: ElevationTheme.surfaces.light.sunken,
      color: shades[7],
      border: "1px solid transparent",
    };
  }

  if (variant === "light") {
    return {
      background: shades[0],
      hover: shades[1],
      color: shades[7],
      border: `1px solid ${BorderTheme.colors.light.default}`,
    };
  }

  if (variant === "default") {
    return {
      background: ElevationTheme.surfaces.light.raised,
      hover: ElevationTheme.surfaces.light.sunken,
      color: theme.colors.neutral[8],
      border: `1px solid ${BorderTheme.colors.light.default}`,
    };
  }

  return resolved;
}

/** Theme available to theme callers. */
export const Theme = createTheme({
  scale: 1,
  fontFamily: "Figtree, sans-serif",
  primaryShade: { light: PRIMARY_COLOR_LIGHT_SHADE, dark: 8 },
  // Mantine v10 turns contrast correction on by default. The app's palettes
  // were tuned without it, so it stays off.
  autoContrast: false,
  primaryColor: "primary",
  defaultRadius: "sm",
  respectReducedMotion: true,
  shadows: ElevationTheme.shadows,
  radius: BorderTheme.radius,

  variantColorResolver: avandarVariantColorResolver,

  components: THEME_COMPONENTS,

  // The v9 built-in palettes (gray, red, and the rest) keep the app's look on
  // Mantine v10, whose own defaults are OKLCH palettes with different shades.
  colors: { ...V9_DEFAULT_COLORS, ...THEME_COLOR_SHADES },

  breakpoints: {
    xs: "36em",
    sm: "48em",
    md: "62em",
    lg: "75em",
    xl: "88em",
  },

  spacing: {
    xxxs: "calc(0.125rem * var(--mantine-scale))",
    xxs: "calc(0.25rem * var(--mantine-scale))",
    xs: "calc(0.5rem * var(--mantine-scale))",
    sm: "calc(0.75rem * var(--mantine-scale))",
    md: "calc(1rem * var(--mantine-scale))",
    lg: "calc(1.5rem * var(--mantine-scale))",
    xl: "calc(2rem * var(--mantine-scale))",
    xxl: "calc(3rem * var(--mantine-scale))",
    xxxl: "calc(4rem * var(--mantine-scale))",
  },

  other: {
    primaryColor: AVANDAR_BLUE_SHADES[PRIMARY_COLOR_LIGHT_SHADE],
    zIndex: {
      appSlate: APP_SLATE_Z_INDEX,
      appChrome: APP_CHROME_Z_INDEX,
      floatingPanel: FLOATING_PANEL_Z_INDEX,
      modal: MODAL_ROOT_Z_INDEX,
      popover: POPOVER_Z_INDEX,
      notifications: NOTIFICATIONS_Z_INDEX,
    },
    elevation: ElevationTheme,
    borders: BorderTheme,
    animation: AnimationTheme,
    overlay: OverlayTheme,
    navbar: {
      backgroundColor: NEUTRAL_SHADES[6],
      textColor: DEFAULT_THEME.white,
      hoverBackgroundColor: NEUTRAL_SHADES[7],
      activeBackgroundColor: NEUTRAL_SHADES[7],
      activeHoverBackgroundColor: NEUTRAL_SHADES[7],
    },
  },
}) as MantineTheme;

export { AnimationTheme } from "./AnimationTheme/AnimationTheme";
export { BorderTheme } from "./BorderTheme";
export { ElevationTheme } from "./ElevationTheme";
export { OverlayTheme } from "./OverlayTheme";

/** Shared theme colors configuration. */
export const ThemeColors = { ...DEFAULT_THEME.colors, ...Theme.colors };

export { cssVariablesResolver } from "./cssVariablesResolver";

export {
  APP_CHAT_ASIDE_Z_INDEX,
  APP_CHROME_Z_INDEX,
  APP_SLATE_Z_INDEX,
  APP_UPDATE_Z_INDEX,
  DEFAULT_MODAL_PROPS,
  FLOATING_PANEL_Z_INDEX,
  MODAL_ABOVE_NUX_TOUR_Z_INDEX,
  MODAL_ROOT_Z_INDEX,
  NOTIFICATIONS_Z_INDEX,
  NUX_CHECKLIST_Z_INDEX,
  NUX_TOUR_Z_INDEX,
  POPOVER_Z_INDEX,
  PRODUCT_DRAWER_ROOT_CLASSNAME,
  PRODUCT_DRAWER_ROOT_SELECTOR,
  PRODUCT_MODAL_ROOT_CLASSNAME,
  PRODUCT_MODAL_ROOT_SELECTOR,
} from "./Theme.constants";
