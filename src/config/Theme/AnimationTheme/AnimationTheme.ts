/**
 * Motion design tokens for Avandar.
 *
 * Prefer CSS transitions and Mantine's Transition component. These values are
 * exposed as CSS variables via Theme's cssVariablesResolver.
 */
export const ANIMATION_DURATION_MS = {
  /** Theme value for instant. */
  instant: 80,
  /** Theme value for fast. */
  fast: 140,
  /** Theme value for normal. */
  normal: 200,
  /** Theme value for moderate. */
  moderate: 270,
  /** Theme value for slow. */
  slow: 350,
} as const;

/** Animation duration available to animation theme callers. */
export const ANIMATION_DURATION = {
  /** Theme value for instant. */
  instant: `${ANIMATION_DURATION_MS.instant}ms`,
  /** Theme value for fast. */
  fast: `${ANIMATION_DURATION_MS.fast}ms`,
  /** Theme value for normal. */
  normal: `${ANIMATION_DURATION_MS.normal}ms`,
  /** Theme value for moderate. */
  moderate: `${ANIMATION_DURATION_MS.moderate}ms`,
  /** Theme value for slow. */
  slow: `${ANIMATION_DURATION_MS.slow}ms`,
} as const;

/** Ease-out curves tuned for snappy, flowing micro-interactions. */
export const ANIMATION_EASING = {
  /** Theme value for out. */
  out: "cubic-bezier(0.16, 1, 0.3, 1)",
  /** Theme value for out soft. */
  outSoft: "cubic-bezier(0.33, 1, 0.68, 1)",
  /** Theme value for in out. */
  inOut: "cubic-bezier(0.45, 0, 0.55, 1)",
  /** Springy overshoot for ooze-in surfaces. */
  spring: "cubic-bezier(0.2, 0.9, 0.25, 1.35)",
  /** Quick ease for swipe-away dismissals. */
  swipeOut: "cubic-bezier(0.45, 0, 0.75, 0.6)",
  /** Overshoot ease for overlay pop-in (modals, dropzone, tour tooltips). */
  pop: "cubic-bezier(0.34, 1.56, 0.64, 1)",
} as const;

/**
 * Reusable CSS animation presets (global classes in animationPresets.css).
 * Pair ooze-in with `buildAnimateOriginStyle` for trigger-anchored motion.
 */
export const ANIMATION_PRESET = {
  /** Theme value for active. */
  active: {
    className: "ava-animate-active",
  },
  /** Theme value for ooze in. */
  oozeIn: {
    className: "ava-animate-ooze-in",
    durationMs: 280,
    easing: ANIMATION_EASING.spring,
  },
  /** Theme value for swipe out. */
  swipeOut: {
    className: "ava-animate-swipe-out",
    durationMs: ANIMATION_DURATION_MS.fast,
    easing: ANIMATION_EASING.swipeOut,
    translateYPx: -12,
  },
  /**
   * Scale-blur overshoot used by modals, the dropzone import card, and
   * onboarding tour tooltips.
   */
  popIn: {
    className: "ava-animate-pop-in",
    durationMs: 380,
    easing: ANIMATION_EASING.pop,
    from: {
      transform: "scale(0.72) translateY(20px)",
      filter: "blur(10px)",
    },
  },
  /** Reduced motion duration ms used by animation preset. */
  reducedMotionDurationMs: 120,
} as const;

type TransitionPart = {
  /** One or more CSS properties sharing the same duration and easing. */
  properties: string | readonly string[];
  duration: keyof typeof ANIMATION_DURATION;
  easing?: keyof typeof ANIMATION_EASING;
};

/**
 * Compose a CSS `transition` shorthand value from one or more property groups.
 * Each group shares a duration and easing; properties within a group are
 * expanded into separate comma-separated entries.
 */
function transition(parts: readonly TransitionPart[]): string {
  return parts
    .flatMap(({ properties, duration, easing = "out" }) => {
      const props = typeof properties === "string" ? [properties] : properties;
      return props.map((p) => {
        return `${p} ${ANIMATION_DURATION[duration]} ${ANIMATION_EASING[easing]}`;
      });
    })
    .join(", ");
}

/** Animation transition available to animation theme callers. */
export const ANIMATION_TRANSITION = {
  /** Theme value for colors. */
  colors: transition([
    {
      properties: ["color", "background-color", "border-color"],
      duration: "fast",
    },
  ]),
  /** Theme value for transform. */
  transform: transition([{ properties: "transform", duration: "normal" }]),
  /** Theme value for opacity. */
  opacity: transition([{ properties: "opacity", duration: "normal" }]),
  /** Theme value for shadow. */
  shadow: transition([{ properties: "box-shadow", duration: "normal" }]),
  /** Theme value for interactive. */
  interactive: transition([
    {
      properties: ["color", "background-color", "border-color"],
      duration: "fast",
    },
    { properties: "box-shadow", duration: "normal" },
    { properties: "opacity", duration: "fast" },
  ]),
} as const;

/** Spring pop for modal content (matches AppDropzone import card). */
export const MODAL_CONTENT_TRANSITION = {
  /** Theme value for transition. */
  transition: {
    in: {
      opacity: 1,
      transform: "scale(1) translateY(0)",
      filter: "blur(0)",
    },
    out: {
      opacity: 0,
      transform: ANIMATION_PRESET.popIn.from.transform,
      filter: ANIMATION_PRESET.popIn.from.filter,
    },
    common: { transformOrigin: "center center" },
    transitionProperty: "transform, opacity, filter",
  },
  /** Theme value for duration. */
  duration: ANIMATION_PRESET.popIn.durationMs,
  /** Theme value for timing function. */
  timingFunction: ANIMATION_PRESET.popIn.easing,
} as const;

/** Default Mantine overlay transition presets. */
export const MANTINE_TRANSITION_PROPS = {
  /** Theme value for modal. */
  modal: MODAL_CONTENT_TRANSITION,
  /** Theme value for modal overlay. */
  modalOverlay: {
    transition: "fade" as const,
    duration: ANIMATION_DURATION_MS.fast,
    timingFunction: ANIMATION_EASING.out,
  },
  /** Theme value for drawer. */
  drawer: {
    transition: "slide-left" as const,
    duration: ANIMATION_DURATION_MS.moderate,
    timingFunction: ANIMATION_EASING.out,
  },
  /** Theme value for menu. */
  menu: {
    transition: "pop" as const,
    duration: ANIMATION_DURATION_MS.fast,
    timingFunction: ANIMATION_EASING.out,
  },
  /** Theme value for popover. */
  popover: {
    transition: "pop" as const,
    duration: ANIMATION_DURATION_MS.fast,
    timingFunction: ANIMATION_EASING.out,
  },
  /** Same motion as Menu dropdowns (Save As, etc.). */
  comboboxDropdown: {
    transition: "pop" as const,
    duration: ANIMATION_DURATION_MS.fast,
    timingFunction: ANIMATION_EASING.out,
  },
  /** Theme value for tooltip. */
  tooltip: {
    transition: "fade" as const,
    duration: ANIMATION_DURATION_MS.fast,
    timingFunction: ANIMATION_EASING.out,
  },
  /**
   * Bottom-center toasts use Mantine's built-in translateY motion (see
   * `@mantine/notifications` getNotificationStateStyles), not Transition
   * presets.
   */
  notification: {
    transition: "slide-up" as const,
    duration: ANIMATION_DURATION_MS.moderate,
    timingFunction: ANIMATION_EASING.out,
  },
} as const;

/** Default `<Notifications />` props (position: slide-up / slide-down). */
export const DEFAULT_NOTIFICATIONS_PROPS = {
  /** Theme value for position. */
  position: "bottom-center" as const,
  /** Theme value for transition duration. */
  transitionDuration: ANIMATION_DURATION_MS.moderate,
} as const;

/** Default props for Mantine Combobox (Select, MultiSelect, Autocomplete). */
export const DEFAULT_COMBOBOX_PROPS = {
  /** Theme value for radius. */
  radius: "sm",
  /** Theme value for shadow. */
  shadow: "md",
  /** Theme value for transition props. */
  transitionProps: MANTINE_TRANSITION_PROPS.comboboxDropdown,
} as const;

/** Animation theme available to animation theme callers. */
export const AnimationTheme = {
  /** Theme value for duration ms. */
  durationMs: ANIMATION_DURATION_MS,
  /** Theme value for duration. */
  duration: ANIMATION_DURATION,
  /** Theme value for easing. */
  easing: ANIMATION_EASING,
  /** Theme value for transition. */
  transition: ANIMATION_TRANSITION,
  /** Theme value for preset. */
  preset: ANIMATION_PRESET,
  /** Theme value for mantine. */
  mantine: MANTINE_TRANSITION_PROPS,
  /** Theme value for combobox. */
  combobox: DEFAULT_COMBOBOX_PROPS,
} as const;
