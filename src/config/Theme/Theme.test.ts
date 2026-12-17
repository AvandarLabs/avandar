import {
  DEFAULT_THEME,
  defaultVariantColorsResolver,
  getDefaultZIndex,
  mergeMantineTheme,
  V9_DEFAULT_COLORS,
  v9CssVariablesResolver,
} from "@mantine/core";
import { describe, expect, it } from "vitest";
import {
  ANIMATION_PRESET,
  AnimationTheme,
  APP_CHAT_ASIDE_Z_INDEX,
  APP_CHROME_Z_INDEX,
  APP_SLATE_Z_INDEX,
  cssVariablesResolver,
  MODAL_ABOVE_NUX_TOUR_Z_INDEX,
  MODAL_ROOT_Z_INDEX,
  NOTIFICATIONS_Z_INDEX,
  NUX_CHECKLIST_Z_INDEX,
  NUX_TOUR_Z_INDEX,
  POPOVER_Z_INDEX,
  PRODUCT_DRAWER_ROOT_CLASSNAME,
  PRODUCT_MODAL_ROOT_CLASSNAME,
  Theme,
} from "@/config/Theme";
import { NEUTRAL_SHADES } from "../../../shared/config/Theme";

describe("Theme modal stacking", () => {
  it("orders slate → chrome → modal → popover → notifications", () => {
    expect(APP_CHROME_Z_INDEX).toBeGreaterThan(APP_SLATE_Z_INDEX);
    expect(MODAL_ROOT_Z_INDEX).toBeGreaterThan(APP_CHROME_Z_INDEX);
    expect(POPOVER_Z_INDEX).toBeGreaterThan(MODAL_ROOT_Z_INDEX);
    expect(NOTIFICATIONS_Z_INDEX).toBeGreaterThan(POPOVER_Z_INDEX);
  });

  it("lifts the slate over the shell so its drop shadow is not clipped", () => {
    // Mantine paints the navbar and aside one above the AppShell tier.
    expect(APP_SLATE_Z_INDEX).toBeGreaterThan(getDefaultZIndex("app") + 1);
  });

  it("keeps the slate under every Mantine overlay default", () => {
    // The slate z-index makes the slate a stacking context, so anything
    // meant to cover it (Drawer, Spotlight, and the rest of Mantine's
    // untouched "modal" tier) has to outrank it.
    expect(APP_SLATE_Z_INDEX).toBeLessThan(getDefaultZIndex("modal"));
  });

  it("paints the docked chat aside over the slate's shadow and under every overlay", () => {
    // The docked chat aside is fused to the slate's inline-end edge, so it
    // has to cover the slate's shadow rather than wear it.
    expect(APP_CHAT_ASIDE_Z_INDEX).toBeGreaterThan(APP_SLATE_Z_INDEX);
    expect(APP_CHAT_ASIDE_Z_INDEX).toBeLessThan(getDefaultZIndex("modal"));
    expect(APP_CHAT_ASIDE_Z_INDEX).toBeLessThan(APP_CHROME_Z_INDEX);
  });

  it("clears the onboarding tour tooltip, not only its overlay", () => {
    expect(NUX_TOUR_Z_INDEX).toBe(MODAL_ROOT_Z_INDEX);
    expect(MODAL_ABOVE_NUX_TOUR_Z_INDEX).toBeGreaterThan(NUX_TOUR_Z_INDEX + 1);
    expect(POPOVER_Z_INDEX).toBeGreaterThan(MODAL_ABOVE_NUX_TOUR_Z_INDEX);
  });

  it("stacks the tour tooltip above the checklist, and the checklist above the overlay", () => {
    expect(NUX_CHECKLIST_Z_INDEX).toBe(NUX_TOUR_Z_INDEX + 1);
    expect(MODAL_ABOVE_NUX_TOUR_Z_INDEX).toBeGreaterThan(
      NUX_CHECKLIST_Z_INDEX + 1,
    );
    expect(POPOVER_Z_INDEX).toBeGreaterThan(MODAL_ABOVE_NUX_TOUR_Z_INDEX);
  });

  it("registers Modal defaults on the theme", () => {
    const modal = Theme.components?.Modal;
    expect(modal).toBeDefined();
    if (modal === undefined) {
      throw new Error("Expected Theme.components.Modal");
    }
    expect(modal.defaultProps?.zIndex).toBe(MODAL_ROOT_Z_INDEX);
    expect(modal.defaultProps?.classNames?.root).toBe(
      PRODUCT_MODAL_ROOT_CLASSNAME,
    );
  });

  it("marks every Drawer root so the checklist can step aside for it", () => {
    const drawer = Theme.components?.Drawer;
    if (drawer === undefined) {
      throw new Error("Expected Theme.components.Drawer");
    }
    expect(drawer.classNames).toEqual({ root: PRODUCT_DRAWER_ROOT_CLASSNAME });
  });

  it("exposes the slate and chrome tiers on theme.other.zIndex", () => {
    expect(Theme.other.zIndex.appSlate).toBe(APP_SLATE_Z_INDEX);
    expect(Theme.other.zIndex.appChrome).toBe(APP_CHROME_Z_INDEX);
    expect(Theme.other.zIndex.modal).toBe(MODAL_ROOT_Z_INDEX);
  });

  it("publishes the slate tier as a CSS variable for AppSlate", () => {
    const resolved = cssVariablesResolver(
      mergeMantineTheme(DEFAULT_THEME, Theme),
    );
    expect(resolved.variables["--mantine-z-index-app-slate"]).toBe(
      String(APP_SLATE_Z_INDEX),
    );
  });
});

describe("Theme design tokens", () => {
  it("registers interactive transitions on primary components", () => {
    expect(Theme.components?.Button).toBeDefined();
    expect(Theme.components?.Paper?.defaultProps?.withBorder).toBe(true);
    expect(Theme.components?.Modal?.defaultProps?.radius).toBe("xl");
    expect(
      Theme.components?.Modal?.defaultProps?.overlayProps?.style
        ?.backdropFilter,
    ).toBe("var(--ava-overlay-backdrop-filter)");
    expect(
      Theme.components?.Modal?.defaultProps?.transitionProps?.duration,
    ).toBe(ANIMATION_PRESET.popIn.durationMs);
  });

  it("lets a Paper's own CSS override the themed border color", () => {
    // Theme `styles` land as an inline style, which no CSS module class can
    // beat. Routing the color through a custom property is what lets the
    // slate paint its neutral.7 edge while every other Paper keeps the
    // default token.
    const paperStyles = Theme.components?.Paper?.styles as
      | { root?: { borderColor?: string } }
      | undefined;
    expect(paperStyles?.root?.borderColor).toBe(
      "var(--ava-paper-border-color, var(--ava-border-default))",
    );
  });

  it("exposes overlay pop-in motion as CSS variables", () => {
    const resolved = cssVariablesResolver(
      mergeMantineTheme(DEFAULT_THEME, Theme),
    );
    expect(resolved.variables["--ava-animation-duration-pop-in"]).toBe(
      `${ANIMATION_PRESET.popIn.durationMs}ms`,
    );
    expect(resolved.variables["--ava-animation-easing-pop"]).toBe(
      AnimationTheme.easing.pop,
    );
    expect(resolved.variables["--ava-animate-pop-in-from-transform"]).toBe(
      ANIMATION_PRESET.popIn.from.transform,
    );
    expect(resolved.variables["--ava-animate-pop-in-from-filter"]).toBe(
      ANIMATION_PRESET.popIn.from.filter,
    );
  });

  it("lets a Paper's own CSS override the themed border color", () => {
    // Theme `styles` land as an inline style, which no CSS module class can
    // beat. Routing the color through a custom property is what lets the
    // slate paint its neutral.7 edge while every other Paper keeps the
    // default token.
    const paperStyles = Theme.components?.Paper?.styles as
      | { root?: { borderColor?: string } }
      | undefined;
    expect(paperStyles?.root?.borderColor).toBe(
      "var(--ava-paper-border-color, var(--ava-border-default))",
    );
  });

  it("uses a visible palette border for outline buttons", () => {
    const resolver = Theme.variantColorResolver;
    expect(resolver).toBeDefined();
    if (resolver === undefined) {
      throw new Error("Expected Theme.variantColorResolver");
    }

    const outlineNeutral = resolver({
      color: "neutral",
      variant: "outline",
      theme: Theme,
    });
    const defaultOutline = defaultVariantColorsResolver({
      color: "neutral",
      variant: "outline",
      theme: Theme,
    });

    expect(outlineNeutral.border).toBe(`1px solid ${NEUTRAL_SHADES[4]}`);
    expect(outlineNeutral.border).not.toBe(defaultOutline.border);
  });

  it("animates Combobox dropdowns with the same pop transition as Menu", () => {
    const combobox = Theme.components?.Combobox;
    expect(combobox?.defaultProps?.transitionProps?.transition).toBe("pop");
    expect(combobox?.defaultProps?.transitionProps?.duration).toBe(140);
    expect(
      Theme.components?.Menu?.defaultProps?.transitionProps?.transition,
    ).toBe("pop");
  });
});

describe("Theme Mantine v9 appearance", () => {
  it("keeps the Mantine v9 built-in palettes and contrast defaults", () => {
    expect(Theme.colors.gray).toEqual(V9_DEFAULT_COLORS.gray);
    expect(Theme.colors.red).toEqual(V9_DEFAULT_COLORS.red);
    expect(Theme.autoContrast).toBe(false);
  });

  it("keeps the app palettes over the v9 built-ins", () => {
    expect(Theme.colors.neutral).toEqual(NEUTRAL_SHADES);
  });

  it("resolves Mantine's semantic variables with the v9 resolver", () => {
    const theme = mergeMantineTheme(DEFAULT_THEME, Theme);
    const resolved = cssVariablesResolver(theme);
    const v9Resolved = v9CssVariablesResolver(theme);
    expect(resolved.light["--mantine-color-surface-input"]).toBe(
      v9Resolved.light["--mantine-color-surface-input"],
    );
    expect(resolved.dark["--mantine-color-surface-page"]).toBe(
      v9Resolved.dark["--mantine-color-surface-page"],
    );
  });

  it("keeps app overrides on top of the v9 resolver", () => {
    const theme = mergeMantineTheme(DEFAULT_THEME, Theme);
    const resolved = cssVariablesResolver(theme);
    expect(resolved.light["--mantine-color-text"]).toBe(NEUTRAL_SHADES[9]);
    expect(resolved.variables["--mantine-z-index-modal"]).toBe(
      String(MODAL_ROOT_Z_INDEX),
    );
  });
});
