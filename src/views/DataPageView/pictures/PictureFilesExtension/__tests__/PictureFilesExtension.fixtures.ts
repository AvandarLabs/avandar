/** Creates valid image files and file events for the picture gesture tests. */
import type { Editor } from "@tiptap/core";

type DragFilesOptions = {
  target: Element;
  name: string;
  files: File[];
  x: number;
  y: number;
};

/** Gives the extension a PNG signature to inspect before enqueueing a file. */
export function pictureFile(name: string): File {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return new File([png], name, { type: "image/png" });
}

/** Dispatches a file drag at test coordinates for drop and guard tests. */
export function dragFiles(options: DragFilesOptions): Event {
  const { target, name, files, x, y } = options;
  const event = new Event(name, { bubbles: true, cancelable: true });
  Object.defineProperties(event, {
    dataTransfer: { value: { types: ["Files"], files, dropEffect: "" } },
    clientX: { value: x },
    clientY: { value: y },
  });
  target.dispatchEvent(event);
  return event;
}

/** Builds a clipboard event for direct calls to the paste handler. */
export function makePicturePasteEvent({
  files,
  html = "",
}: {
  files: File[];
  html?: string;
}): ClipboardEvent {
  const clipboardData = new DataTransfer();
  files.forEach((file) => {
    clipboardData.items.add(file);
  });
  clipboardData.setData("text/html", html);
  return new ClipboardEvent("paste", {
    bubbles: true,
    cancelable: true,
    clipboardData,
  });
}

/** Dispatches a paste through the editor's DOM for clipboard gesture tests. */
export function pasteFiles({
  editor,
  files,
  html,
}: {
  editor: Editor;
  files: File[];
  html?: string;
}): ClipboardEvent {
  const event = makePicturePasteEvent({ files, html });
  editor.view.dom.dispatchEvent(event);
  return event;
}
