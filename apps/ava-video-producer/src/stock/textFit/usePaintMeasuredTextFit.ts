import { createContext, useContext } from "react";

/** Carries the stock renderer's contract mode to its text primitives. */
export const PaintMeasuredTextFitContext = createContext<boolean | undefined>(
  undefined,
);

/** Returns whether the enclosing stock contract measures its painted text. */
export function usePaintMeasuredTextFit(): boolean | undefined {
  return useContext(PaintMeasuredTextFitContext);
}
