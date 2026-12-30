/* oxlint-disable typescript/no-namespace */
import type { UiVizConfig as UiVizConfigT } from "./UiVizConfig.types.ts";

/**
 * Chart settings keyed by result-column names, for example settings passed
 * to chart renderers or saved by a converted data page.
 */
export namespace UiVizConfig {
  export type T = UiVizConfigT;
}
