/** Themes that only change colors, so nothing in the picture moves. */
import { makeClassicTheme } from "../../PrivateCaseConversation/__tests__/makePresetStage";

const PAPER = { ground: "#ffffff", surface: "#ffffff", line: "#b8c4cc" };
const INK = "#edf7f4";

/** Accents that a number, a name or a ring is easily lost on. */
export const ACCENT_THEMES = [
  { name: "clear-accent", color: { accent: "#ffffff40", surface: "#ffffff" } },
  {
    name: "clear-accent-on-paper",
    color: { ...PAPER, text: "#101e28", accent: "#1f6feb40" },
  },
  {
    name: "gray-accent-on-paper",
    color: {
      ...PAPER,
      text: "#333333",
      accent: "#808080",
      onAccent: "#ffffff",
    },
  },
  { name: "strongest-tint", color: {}, alpha: { tint: 1 } },
  {
    name: "strongest-tint-on-paper",
    color: { ...PAPER, text: "#101e28", accent: "#1f6feb" },
    alpha: { tint: 1 },
  },
  {
    name: "accent-like-text",
    color: { accent: INK, text: INK },
    alpha: { tint: 1 },
  },
  {
    name: "clear-accent-like-text",
    color: { accent: `${INK}80`, text: INK },
    alpha: { tint: 1 },
  },
].map(({ name, ...semantic }) => {
  return makeClassicTheme({ name, semantic });
});

const onDarkFill = { ground: "#ffffff", groundFill: "#000000" };

/** Grounds that are painted in something else than the theme's `ground`. */
export const FILL_THEMES = [
  {
    name: "gray-text-on-dark-fill",
    color: { ...onDarkFill, accent: "#ffffff" },
    alpha: { tint: 0.55 },
    data: "#8c8c8c",
  },
  // As readable on the ground as on the accent, but not on the way there.
  {
    name: "text-between-ground-and-accent",
    color: { ...onDarkFill, accent: "#ffffff" },
    alpha: { tint: 1 },
    data: "#767676",
  },
  // Too faint already to lose any more to a tint.
  {
    name: "faint-text-on-dark-fill",
    color: { ...onDarkFill, accent: "#ffffff" },
    alpha: { tint: 0.55 },
    data: "#666666",
  },
  {
    name: "clear-accent-on-dark-fill",
    color: { ...onDarkFill, text: INK, accent: "#1f6febc0" },
    alpha: { tint: 1 },
  },
  {
    name: "gradient-to-the-right",
    color: {
      ground: "#ffffff",
      groundFill: { from: "#000000", to: "#5a5a5a", deg: 90 },
      text: INK,
      accent: "#ffffff",
    },
    alpha: { tint: 0.55 },
  },
  // Names could not be read at its other end, where there are none.
  {
    name: "gradient-to-the-top-left",
    color: {
      ground: "#ffffff",
      groundFill: { from: "#000000", to: "#909090", deg: 290 },
      text: INK,
      accent: "#ffffff",
    },
    alpha: { tint: 0.55 },
  },
  {
    name: "clear-fill",
    color: { ...onDarkFill, groundFill: "#00000020", accent: "#000000" },
    alpha: { tint: 0.55 },
    data: "#555555",
  },
].map(({ name, data, ...semantic }) => {
  const text = data ? { graphic: { data: { color: data } } } : {};
  return makeClassicTheme({ name, semantic: { ...semantic, text } });
});
