import { createContext, useContext } from "react";

/** Carries the stock renderer's contract mode to its text primitives. */
export const PaintMeasuredTextFitContext = createContext<boolean | undefined>(
  undefined,
);

/**
 * Returns true for paint-measured stock contracts and false for declared ones.
 * Outside the stock renderer, returns undefined so explicit hints can still
 * activate own-bounds checks.
 */
export function usePaintMeasuredTextFit(): boolean | undefined {
  return useContext(PaintMeasuredTextFitContext);
}
