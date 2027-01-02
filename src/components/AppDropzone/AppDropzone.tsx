import { MIMEType } from "@avandar/utils";
import { Dropzone } from "@mantine/dropzone";
import { useCallback, useState } from "react";
import classes from "./AppDropzone.module.css";
import { AppDropzoneCard } from "./AppDropzoneCard";
import { AppDropzoneEditors } from "./AppDropzoneEditors";
import { onAppDropzoneDrop } from "./onAppDropzoneDrop";
import type { ReactNode } from "react";

const ACCEPTED_MIME_TYPES = [
  MIMEType.TEXT_CSV,
  MIMEType.APPLICATION_MS_EXCEL,
  MIMEType.APPLICATION_OPENXML_EXCEL,
  MIMEType.APPLICATION_PDF,
];

type Props = { children: ReactNode };

/**
 * Wraps the workspace app shell with a full-screen drop target so the
 * user can drop a CSV or Excel file outside a mounted data page editor.
 * On drop, a confirm dialog opens before the dataset import flow.
 *
 * The overlay dims and blurs the page behind it just enough to read it
 * as an overlay, and the centered card pops in with a smooth scale +
 * un-blur transition every time a drag enters the window.
 */
export function AppDropzone({ children }: Props): JSX.Element {
  const [editorCount, setEditorCount] = useState(0);
  const registerEditor = useCallback(() => {
    setEditorCount((count) => {
      return count + 1;
    });
    return () => {
      setEditorCount((count) => {
        return count - 1;
      });
    };
  }, []);
  const active = editorCount === 0;
  return (
    <AppDropzoneEditors.Provider value={registerEditor}>
      {children}
      <Dropzone.FullScreen
        // Reset Mantine's drag counter when ownership of the drag changes.
        key={active ? "import" : "editor"}
        active={active}
        accept={ACCEPTED_MIME_TYPES}
        onDrop={(files) => {
          return onAppDropzoneDrop(files);
        }}
        classNames={{
          fullScreen: classes.fullScreen,
          root: classes.root,
        }}
      >
        <AppDropzoneCard />
      </Dropzone.FullScreen>
    </AppDropzoneEditors.Provider>
  );
}
