import type { ButtonProps } from "@mantine/core";
import type { UiState } from "@puckeditor/core";

/** Shared size for data page editor Puck header toolbar buttons. */
export const DATA_PAGE_TOOLBAR_BUTTON_SIZE: ButtonProps["size"] = "compact-sm";

/**
 * Canvas viewport that makes the data page frame track the canvas width.
 *
 * Puck's other viewports are fixed pixel widths that it scales down to fit the
 * canvas, which on a laptop lands around 45% and leaves the rows of a table
 * block unreadable. Tracking the canvas renders the data page at 1:1 instead.
 */
export const FULL_WIDTH_CANVAS_VIEWPORT: UiState["viewports"]["current"] = {
  /** Width exposed by `FULL_WIDTH_CANVAS_VIEWPORT`. */
  width: "100%",
  /** Height exposed by `FULL_WIDTH_CANVAS_VIEWPORT`. */
  height: "auto",
};

/**
 * Initial Puck UI state for the data page editor.
 *
 * Starts the canvas at {@link FULL_WIDTH_CANVAS_VIEWPORT} so the first paint is
 * already legible. Puck overwrites this once the canvas iframe mounts, which is
 * what `useFullWidthCanvasViewport` exists to correct.
 */
export const DATA_PAGE_EDITOR_INITIAL_PUCK_UI: Partial<UiState> = {
  viewports: {
    current: FULL_WIDTH_CANVAS_VIEWPORT,
    options: [],
    controlsVisible: true,
  },
};
