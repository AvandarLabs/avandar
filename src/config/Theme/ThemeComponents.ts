import {
  ActionIcon,
  Autocomplete,
  Button,
  Card,
  Combobox,
  Drawer,
  Input,
  Menu,
  Modal,
  MultiSelect,
  Notification,
  Paper,
  Popover,
  Select,
  TagsInput,
  Tooltip,
} from "@mantine/core";
// Imported by direct path (not the `@ui` alias) because tailwind.config.js
// loads `Theme` through jiti, which does not resolve the Vite-only `@ui` alias.
import { cssAvaVar } from "../../../packages/web/ui/src/cssVar/cssVar";
import { AnimationTheme } from "./AnimationTheme/AnimationTheme";
import {
  DEFAULT_MODAL_PROPS,
  POPOVER_Z_INDEX,
  PRODUCT_DRAWER_ROOT_CLASSNAME,
} from "./Theme.constants";
import type {
  ButtonProps,
  MantineTheme,
  MantineThemeComponents,
} from "@mantine/core";

const interactiveTransition = AnimationTheme.transition.interactive;

const COMBOBOX_DEFAULT_PROPS = {
  ...AnimationTheme.combobox,
  zIndex: POPOVER_Z_INDEX,
} as const;

/** Mantine component style and prop defaults used by `Theme`. */
export const THEME_COMPONENTS: MantineThemeComponents = {
  Button: Button.extend({
    defaultProps: {
      radius: "sm",
    },
    styles: (theme: MantineTheme, props: ButtonProps) => {
      return {
        root: {
          transition: interactiveTransition,
          fontWeight: 500,
          ...(props.variant === "default"
            ? {
                borderColor: cssAvaVar("border-default"),
                boxShadow: theme.shadows.xs,
              }
            : {}),
        },
      };
    },
  }),

  ActionIcon: ActionIcon.extend({
    defaultProps: {
      radius: "sm",
    },
    styles: {
      root: {
        transition: interactiveTransition,
      },
    },
  }),

  Paper: Paper.extend({
    defaultProps: {
      radius: "sm",
      shadow: "sm",
      withBorder: true,
    },
    styles: {
      root: {
        // Theme styles render inline, so no CSS module class can override
        // them. A Paper that needs a different edge (the slate, on the dark
        // shell) sets `--ava-paper-border-color` from its own CSS instead.
        borderColor:
          "var(--ava-paper-border-color, var(--ava-border-default))",
        transition: interactiveTransition,
      },
    },
  }),

  Card: Card.extend({
    defaultProps: {
      radius: "sm",
      shadow: "sm",
      withBorder: true,
    },
    styles: {
      root: {
        borderColor: "var(--ava-border-default)",
        transition: interactiveTransition,
      },
    },
  }),

  Modal: Modal.extend({
    defaultProps: DEFAULT_MODAL_PROPS,
    styles: {
      overlay: {
        background: "var(--ava-overlay-background)",
        backdropFilter: "var(--ava-overlay-backdrop-filter)",
      },
      content: {
        backgroundColor: "var(--mantine-color-body)",
        border: "none",
        boxShadow: "var(--ava-overlay-panel-shadow)",
      },
      header: {
        borderBottom: "1px solid var(--ava-border-default)",
        minHeight: "unset",
        padding: "var(--mantine-spacing-sm) var(--mantine-spacing-md)",
      },
      body: {
        // Mantine zeroes body padding-top when a header is present; restore
        // gap below the divider.
        paddingTop: "var(--mantine-spacing-md)",
      },
      title: {
        fontWeight: 600,
      },
    },
  }),

  Drawer: Drawer.extend({
    defaultProps: {
      transitionProps: AnimationTheme.mantine.drawer,
    },
    // Theme-level classNames merge with a drawer's own `classNames` prop,
    // where a default prop would be replaced by it.
    classNames: {
      root: PRODUCT_DRAWER_ROOT_CLASSNAME,
    },
  }),

  Menu: Menu.extend({
    defaultProps: {
      radius: "sm",
      shadow: "md",
      zIndex: POPOVER_Z_INDEX,
      transitionProps: AnimationTheme.mantine.menu,
    },
    styles: {
      dropdown: {
        border: "1px solid var(--ava-border-default)",
      },
      item: {
        transition: AnimationTheme.transition.colors,
      },
    },
  }),

  Popover: Popover.extend({
    defaultProps: {
      radius: "sm",
      shadow: "md",
      zIndex: POPOVER_Z_INDEX,
      transitionProps: AnimationTheme.mantine.popover,
    },
    styles: {
      dropdown: {
        border: "1px solid var(--ava-border-default)",
      },
    },
  }),

  /**
   * Combobox powers Select, MultiSelect, Autocomplete, TagsInput dropdowns.
   * Mantine defaults to `fade` with `duration: 0` (no animation).
   */
  Combobox: Combobox.extend({
    defaultProps: COMBOBOX_DEFAULT_PROPS,
    styles: {
      dropdown: {
        border: "1px solid var(--ava-border-default)",
      },
      option: {
        transition: AnimationTheme.transition.colors,
      },
    },
  }),

  Select: Select.extend({
    defaultProps: {
      radius: "sm",
      comboboxProps: COMBOBOX_DEFAULT_PROPS,
    },
  }),

  MultiSelect: MultiSelect.extend({
    defaultProps: {
      radius: "sm",
      comboboxProps: COMBOBOX_DEFAULT_PROPS,
    },
  }),

  Autocomplete: Autocomplete.extend({
    defaultProps: {
      radius: "sm",
      comboboxProps: COMBOBOX_DEFAULT_PROPS,
    },
  }),

  TagsInput: TagsInput.extend({
    defaultProps: {
      radius: "sm",
      comboboxProps: COMBOBOX_DEFAULT_PROPS,
    },
  }),

  Input: Input.extend({
    defaultProps: {
      radius: "sm",
    },
    styles: {
      input: {
        transition: interactiveTransition,
        borderColor: "var(--ava-border-default)",
        "&:focus": {
          borderColor: "var(--ava-border-focus)",
        },
      },
    },
  }),

  Tooltip: Tooltip.extend({
    defaultProps: {
      radius: "sm",
      zIndex: POPOVER_Z_INDEX,
      transitionProps: AnimationTheme.mantine.tooltip,
    },
  }),

  Notification: Notification.extend({
    defaultProps: {
      radius: "sm",
    },
    styles: {
      root: {
        border: "1px solid var(--ava-border-default)",
        boxShadow: "var(--mantine-shadow-md)",
      },
    },
  }),
};
