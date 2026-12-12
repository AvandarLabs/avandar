/**
 * Returns a string that references a CSS variable (custom property).
 *
 * @example
 * cssVar('mantine-primary-color-6') // "var(--mantine-primary-color-6)"
 *
 * @param {string} name - The name of the CSS variable.
 * @returns {string} The CSS var string that references the CSS variable.
 */
export function cssVar(name: string): string {
  return `var(--${name})`;
}

type ColorVarError =
  "ERROR: This is not a valid Mantine color variable. Try using a dot separator instead of a dash.";

function _toPaletteVarName(colorName: string): string {
  return colorName === "neutral" ? "neutral-palette" : colorName;
}

/**
 * Returns a string that references a Mantine color variable.
 *
 * @example
 * mantineColorVar('primary.8'); // "var(--mantine-color-primary-8)"
 * @example
 * // no shade specified defaults to 6
 * mantineColorVar('primary'); // "var(--mantine-color-primary-6)"
 * @example
 * // `neutral` resolves to the theme palette, because Mantine reserves
 * // `--mantine-color-neutral-*` for its own semantic neutral scale.
 * mantineColorVar('neutral.2'); // "var(--mantine-color-neutral-palette-2)"
 *
 * @param {string} color - The theme color to reference.
 * @returns {string} The Mantine color var string that references the color.
 */
export function mantineColorVar<const T extends string>(
  color: T extends `${string}-${number}` ? ColorVarError : T,
): string {
  const [colorName = color, shade = "6"] = color.split(".");
  return `var(--mantine-color-${_toPaletteVarName(colorName)}-${shade})`;
}

/**
 * Returns a string that references a Mantine color variable.
 *
 * @example
 * mantineVar('shadow-lg'); // "var(--mantine-shadow-lg)"
 *
 * @param {string} name - The base variable name to use
 * @returns {string} The full Mantine var string
 */
export function mantineVar(name: string): string {
  return `var(--mantine-${name})`;
}

/**
 * Returns a string that references an Avandar theme variable.
 *
 * @example
 * cssAvaVar('border-default'); // "var(--ava-border-default)"
 *
 * @param {string} name - The base variable name to use
 * @returns {string} The full Avandar theme var string
 */
export function cssAvaVar(name: string): string {
  return `var(--ava-${name})`;
}
