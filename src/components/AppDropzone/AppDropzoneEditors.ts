import { createContext } from "react";

/** Registers a mounted data page editor until its cleanup runs. */
export const AppDropzoneEditors = createContext<() => () => void>(() => {
  return () => {};
});
