/* oxlint-disable typescript/no-namespace */
import type { UiVizConfig as UiVizConfigT } from "$/models/vizs/UiVizConfig/UiVizConfig.types.ts";

/**
 * Chart settings keyed by result-column names, for example settings passed
 * to chart renderers or saved by a converted data page.
 */
export namespace UiVizConfig {
  /** Configures a visualization using the columns a widget can render. */
  export type T = UiVizConfigT;
}
