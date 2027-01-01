import { useRef } from "react";
import {
  getDataPageAttribute,
  setDataPageAttribute,
} from "@/views/DataPageView/editor/dataPageAttributes";
import { HEADER_UPLOAD_KEYS } from "@/views/DataPageView/pictures/HeaderPicture/useHeaderPicture";
import { setHeaderPart } from "./HeaderPartHelpers/HeaderPartHelpers";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { HeaderPart } from "./HeaderPartHelpers/HeaderPartHelpers";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type { RefObject } from "react";

type EditGuard = { canChange: () => boolean; scrollToHeader: () => void };
type SetupEdits = {
  canChange: EditGuard["canChange"];
  coverSwitch: RefObject<HTMLInputElement | null>;
  onPart: (part: HeaderPart, isOn: boolean) => void;
  onTitle: (isOn: boolean, wasFocused: boolean) => void;
  onStyle: (key: keyof DataPageDocument.Style, value: string) => void;
};
type SetupEditor = DataPageEditorSession["editor"];

function _setupGuard(session: DataPageEditorSession): EditGuard {
  const { editor, isReadOnly, saving } = session;
  const canChange = () => {
    if (
      editor.isDestroyed ||
      !editor.isEditable ||
      isReadOnly ||
      editor.view.dom.closest("[inert]")
    ) {
      return false;
    }
    const { status } = saving.getSnapshot();
    return status !== "stale" && status !== "refused";
  };
  const scrollToHeader = () => {
    editor.view.dom
      .closest("[data-page-width]")
      ?.querySelector("[data-page-header]")
      ?.scrollIntoView({ block: "nearest" });
  };
  return { canChange, scrollToHeader };
}

function _setTitleVisible({
  editor,
  isOn,
}: {
  editor: SetupEditor;
  isOn: boolean;
}): void {
  const current = getDataPageAttribute(editor.state, "header");
  const { hideTitle: _hidden, ...visible } = current;
  setDataPageAttribute(editor, {
    name: "header",
    value: isOn ? visible : { ...visible, hideTitle: true },
  });
}

type SetVisibleHeaderPartOptions = {
  editor: SetupEditor;
  current: DataPageDocument.Header;
  part: HeaderPart;
  isOn: boolean;
  restored: DataPageDocument.Header | undefined;
};

function _setVisibleHeaderPart({
  editor,
  current,
  part,
  isOn,
  restored,
}: SetVisibleHeaderPartOptions): void {
  setDataPageAttribute(editor, {
    name: "header",
    value: setHeaderPart(current, {
      part,
      isOn,
      restored,
    }),
  });
}

function _headerEdits(options: {
  editor: SetupEditor;
  guard: EditGuard;
  coverSwitch: SetupEdits["coverSwitch"];
  restored: RefObject<Partial<Record<HeaderPart, DataPageDocument.Header>>>;
}): Pick<SetupEdits, "onPart" | "onTitle"> {
  const { editor, guard, coverSwitch, restored } = options;
  const { canChange, scrollToHeader } = guard;
  const onPart = (part: HeaderPart, isOn: boolean) => {
    if (!canChange()) {
      return;
    }
    const current = getDataPageAttribute(editor.state, "header");
    if (!isOn) {
      restored.current[part] = current;
      if (part === "cover" || part === "logo") {
        editor.storage.pictureFiles?.uploads.discard(HEADER_UPLOAD_KEYS[part]);
      }
    }
    _setVisibleHeaderPart({
      editor,
      current,
      part,
      isOn,
      restored: restored.current[part],
    });
    if (isOn) {
      scrollToHeader();
    }
  };

  const onTitle: SetupEdits["onTitle"] = (isOn, wasFocused) => {
    if (!canChange()) {
      return;
    }
    if (isOn && wasFocused) {
      coverSwitch.current?.focus();
    }
    _setTitleVisible({ editor, isOn });
    if (isOn) {
      scrollToHeader();
    }
  };
  return { onPart, onTitle };
}

/** Guards setup popup edits while the editor is locked. */
export function usePageSetupEdits(session: DataPageEditorSession): SetupEdits {
  const { editor } = session;
  const coverSwitch = useRef<HTMLInputElement>(null);
  const restored = useRef<Partial<Record<HeaderPart, DataPageDocument.Header>>>(
    {},
  );
  const guard = _setupGuard(session);
  const { canChange } = guard;
  const onStyle: SetupEdits["onStyle"] = (key, value) => {
    if (!canChange()) {
      return;
    }
    setDataPageAttribute(editor, {
      name: "style",
      value: {
        ...getDataPageAttribute(editor.state, "style"),
        [key]: value,
      },
    });
  };
  return {
    ..._headerEdits({ editor, guard, coverSwitch, restored }),
    canChange,
    coverSwitch,
    onStyle,
  };
}
