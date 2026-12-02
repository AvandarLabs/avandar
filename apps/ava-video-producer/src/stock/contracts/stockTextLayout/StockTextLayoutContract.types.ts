import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { TextSlot } from "./stockTextLayout.types";
import type { z } from "zod";

/** Unscaled authored canvas dimensions used by pure stock slot producers. */
export type StockTextCanvas = Readonly<{ width: number; height: number }>;

/** Effective scoped theme and complete input for a preset's slot producer. */
export type StockTextSlotContext<Input> = Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
  canvas: StockTextCanvas;
}>;

/**
 * Paired structural parsing and declared geometry for migrated presets.
 * Absence means legacy validation, never an assertion of text-free content.
 */
export type StockTextLayoutContract<Input> = Readonly<{
  structuralSchema: z.ZodType<Input>;
  /** Structurally validates raw input before invoking the typed producer. */
  getSlots: (context: StockTextSlotContext<unknown>) => readonly TextSlot[];
  /**
   * The renderer reports its own measurements to a text-fit collector, so
   * drawing never runs `getSlots`. The producer remains only as an oracle.
   */
  isRenderDriven?: boolean;
}>;
