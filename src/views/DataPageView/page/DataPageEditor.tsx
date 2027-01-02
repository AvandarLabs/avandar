import { prop } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import {
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import { AppDropzoneEditors } from "@/components/AppDropzone/AppDropzoneEditors";
import { AppSlate } from "@/components/layouts/AppSlate/AppSlate";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { getDataPageAttribute } from "@/views/DataPageView/editor/dataPageAttributes";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { PageBar } from "@/views/DataPageView/page/PageBar/PageBar";
import { PageNotice } from "@/views/DataPageView/page/PageNotice/PageNotice";
import { PageSheet } from "@/views/DataPageView/page/PageSheet/PageSheet";
import { PageViewArea } from "@/views/DataPageView/page/PageView/PageViewArea";
import { PageViewProvider } from "@/views/DataPageView/page/PageView/PageViewContext";
import { useDataPageEditor } from "@/views/DataPageView/page/useDataPageEditor";
import { useConnectPictures } from "@/views/DataPageView/pictures/useConnectPictures";
import { useDataPageSaving } from "@/views/DataPageView/storage/useDataPageSaving/useDataPageSaving";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { User } from "$/models/User/User";
import type { DataPageIdentity } from "@/views/DataPageView/DataPageView";
import type {
  DataPageEditorGuardControls,
  DataPageEditorSession,
} from "@/views/DataPageView/page/DataPageEditorSession";
import type { DataPageStore } from "@/views/DataPageView/storage/DataPageStore.types";
import type { HeldVersions } from "@/views/DataPageView/storage/HeldVersions/useHeldVersions";
import type { Editor } from "@tiptap/react";
import type { ContextType, ReactNode } from "react";

type Props = {
  expectedAccountId?: User.Id;
  startInTitle?: boolean;
  onGuardControls: (controls: DataPageEditorGuardControls | undefined) => void;
  askToDropHeldVersion: (id: string) => void;
  isLeaveDialogActive: boolean;
  page: DataPageIdentity | undefined;
  heldVersions: HeldVersions;
  onOpenCopy?: DataPageEditorSession["onOpenCopy"];
  document: DataPageDocument.T;
  pageType: DataPageType;

  /** The revision `document` was loaded at. */
  revision: number;
  store: DataPageStore;

  /** Shows the page without a way to change or save it. */
  isReadOnly?: boolean;
};

function _getPortalMenus(options: {
  editor: Editor;
  frame: HTMLElement | null;
}): Array<HTMLElement | null | undefined> {
  const { editor, frame } = options;
  const menus = [
    ...document.querySelectorAll<HTMLElement>("[data-picture-menu]"),
  ].filter((menu) => {
    const id = menu.getAttribute("aria-labelledby");
    return id !== null && frame?.contains(document.getElementById(id));
  });
  const listId = editor.view.dom.getAttribute("aria-controls");
  const slashMenu = listId
    ? document.getElementById(listId)?.closest<HTMLElement>("[data-slash-menu]")
    : null;
  const popoverTargets = frame?.querySelectorAll(
    "[data-page-setup-trigger][aria-controls], [data-filter-chip][aria-controls]",
  );
  const popovers = Array.from(popoverTargets ?? [], (target) => {
    const id = target.getAttribute("aria-controls");
    return id ? document.getElementById(id) : null;
  });
  return [...menus, slashMenu, ...popovers];
}

function _lockEditorPage(editor: Editor): () => void {
  const sheet = editor.view.dom.closest<HTMLElement>("[data-page-width]");
  if (!sheet) {
    return () => {};
  }
  const focused = document.activeElement;
  if (
    focused instanceof HTMLInputElement &&
    sheet.contains(focused) &&
    focused.hasAttribute("data-picture-description")
  ) {
    focused.blur();
  }
  const frame = sheet.closest<HTMLElement>("[data-data-page-editor]");
  const elements = [sheet, frame, ..._getPortalMenus({ editor, frame })].filter(
    (element): element is HTMLElement => {
      return element != null;
    },
  );
  const previous = elements.map(prop("inert"));
  elements.forEach((element) => {
    element.inert = true;
  });
  return () => {
    elements.forEach((element, index) => {
      element.inert = previous[index] ?? false;
    });
  };
}

function useEditorGuardControls(
  options: Readonly<{
    editor: ReturnType<typeof useDataPageEditor>["editor"];
    saving: ReturnType<typeof useDataPageSaving>;
    heldVersions: HeldVersions;
    onGuardControls: Props["onGuardControls"];
  }>,
): void {
  const { editor, saving, heldVersions, onGuardControls } = options;
  const heldCurrentVersion = useRef(false);
  const holdCurrentVersion = useCallback(() => {
    if (!heldCurrentVersion.current) {
      heldCurrentVersion.current = true;
      heldVersions.hold(
        DataPageEditorAdapter.fromEditor(
          AddLine.getCleanDoc(editor.view).toJSON(),
        ),
        getDataPageAttribute(editor.state, "pageType"),
      );
    }
  }, [editor, heldVersions]);
  useLayoutEffect(() => {
    if (saving.status === "stale") {
      holdCurrentVersion();
    }
  }, [saving.status, holdCurrentVersion]);
  useLayoutEffect(() => {
    onGuardControls({
      saving,
      pictures: editor.storage.pictureFiles.uploads,
      holdCurrentVersion,
      lockPage: () => {
        return _lockEditorPage(editor);
      },
    });
    return () => {
      return onGuardControls(undefined);
    };
  }, [onGuardControls, saving, holdCurrentVersion, editor]);
}

type EditorSessionOptions = {
  startInTitle: boolean;
  editor: ReturnType<typeof useDataPageEditor>["editor"];
  widgetHosts: ReturnType<typeof useDataPageEditor>["widgetHosts"];
  interactions: ReturnType<typeof useDataPageEditor>["interactions"];
  saving: ReturnType<typeof useDataPageSaving>;
  isReadOnly: boolean;
  page: Props["page"];
  heldVersions: HeldVersions;
  onOpenCopy: Props["onOpenCopy"];
  askToDropHeldVersion: Props["askToDropHeldVersion"];
  isLeaveDialogActive: boolean;
};

function useEditorSession(
  options: Readonly<EditorSessionOptions>,
): NonNullable<ContextType<typeof DataPageEditorSessionContext>> {
  const {
    startInTitle,
    editor,
    widgetHosts,
    interactions,
    saving,
    isReadOnly,
    page,
    heldVersions,
    onOpenCopy,
    askToDropHeldVersion,
    isLeaveDialogActive,
  } = options;
  return useMemo(() => {
    return {
      startInTitle,
      editor,
      widgetHosts,
      interactions,
      saving,
      isReadOnly:
        isReadOnly || saving.status === "stale" || saving.status === "refused",
      page,
      heldVersions,
      onOpenCopy,
      askToDropHeldVersion,
      isLeaveDialogActive,
    };
  }, [
    startInTitle,
    editor,
    widgetHosts,
    interactions,
    saving,
    isReadOnly,
    page,
    heldVersions,
    onOpenCopy,
    askToDropHeldVersion,
    isLeaveDialogActive,
  ]);
}

type OpenEditorOptions = Pick<
  Props,
  | "document"
  | "pageType"
  | "store"
  | "revision"
  | "heldVersions"
  | "onGuardControls"
  | "expectedAccountId"
> & {
  ariaLabel: string;
  isReadOnly: boolean;
  dataPageId: DataPageIdentity["dataPageId"] | undefined;
};

function useOpenEditor(options: Readonly<OpenEditorOptions>) {
  const registerEditor = useContext(AppDropzoneEditors);
  useLayoutEffect(registerEditor, [registerEditor]);
  const { store, revision, isReadOnly, heldVersions, onGuardControls } =
    options;
  const { editor, widgetHosts, interactions } = useDataPageEditor({
    document: options.document,
    pageType: options.pageType,
    ariaLabel: options.ariaLabel,
    isReadOnly,
    pictureFiles: {
      dataPageId: options.dataPageId,
      expectedAccountId: options.expectedAccountId,
    },
    onEnterTitle: () => {
      document.querySelector<HTMLElement>("[data-page-title]")?.focus();
    },
  });
  const saving = useDataPageSaving({ editor, store, revision, isReadOnly });
  useConnectPictures({ editor, getSavingSnapshot: saving.getSnapshot });
  useEditorGuardControls({ editor, saving, heldVersions, onGuardControls });
  return { editor, widgetHosts, interactions, saving };
}

/** An open page: its bar, its title and its blocks, all editable. */
export function DataPageEditor({
  startInTitle = false,
  isReadOnly = false,
  page,
  onOpenCopy,
  askToDropHeldVersion,
  isLeaveDialogActive,
  ...editorOptions
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const editorSetup = useOpenEditor({
    ...editorOptions,
    ariaLabel: t`Page content`,
    isReadOnly,
    dataPageId: page?.dataPageId,
  });
  const session = useEditorSession({
    ...editorSetup,
    startInTitle,
    isReadOnly,
    heldVersions: editorOptions.heldVersions,
    page,
    onOpenCopy,
    askToDropHeldVersion,
    isLeaveDialogActive,
  });
  return (
    <DataPageEditorSessionContext.Provider value={session}>
      <PageViewProvider>
        <AppSlate
          frameProps={{ "data-data-page-editor": "" }}
          title={t`Page`}
          containerProps={{ bg: "white" }}
          toolbarButtonSection={<PageBar />}
        >
          <PageNotice />
          <PageViewArea>
            <PageSheet />
          </PageViewArea>
        </AppSlate>
      </PageViewProvider>
    </DataPageEditorSessionContext.Provider>
  );
}
