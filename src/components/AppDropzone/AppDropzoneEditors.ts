import { createContext } from "react";

/**
 * AppDropzone provides this registration to DataPageEditor so the global
 * import dropzone stays hidden while the editor is mounted.
 */
export const AppDropzoneEditors = createContext<() => () => void>(() => {
  return () => {};
});
