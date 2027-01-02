import { useLingui } from "@lingui/react/macro";
import { useEditorState } from "@tiptap/react";
import { useLayoutEffect, useMemo } from "react";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { useLiveGadgetDataSource } from "@/views/DataPageView/gadgets/data/useLiveGadgetDataSource";
import { useFilterChoices } from "@/views/DataPageView/reader/useFilterChoices/useFilterChoices";
import { useDataPageEditorSession } from "../../DataPageEditorSession";
import { PagePlace } from "../PagePlace/PagePlace";
import { PagePreviewNotice } from "../PagePreviewNotice";
import { usePageViewArea } from "../PageViewContext";
import { PageViewLine } from "../PageViewLine";
import classes from "./PageReaderView.module.css";
import { ReadingArea } from "./ReadingArea";
import type { PageView } from "../PageViewContext";
import type { ReactNode } from "react";

type Props = { view: Exclude<PageView, "edit"> };

function useRestorePagePlace({
  area,
  place,
  isPhonePreview,
}: Readonly<
  Pick<ReturnType<typeof usePageViewArea>, "area" | "place"> & {
    isPhonePreview: boolean;
  }
>): void {
  useLayoutEffect(
    function restoreReaderPlace() {
      const scroller = PagePlace.getScrollerFromArea(
        area.current ?? undefined,
        isPhonePreview,
      );
      if (scroller) {
        PagePlace.restoreInScroller(scroller, place.current);
      }
    },
    [area, place, isPhonePreview],
  );
}

function useReaderPageDocument(
  editor: ReturnType<typeof useDataPageEditorSession>["editor"],
) {
  const document = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      return AddLine.getCleanDoc(current.view);
    },
    equalityFn: (previous, nextDocument) => {
      return nextDocument !== null && previous.eq(nextDocument);
    },
  });
  return useMemo(() => {
    return DataPageEditorAdapter.fromEditor(document.toJSON());
  }, [document]);
}

/**
 * Shows PageViewArea's current editor document with independent filter choices.
 */
export function PageReaderView({ view }: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { editor, page } = useDataPageEditorSession();
  const { setView, area, place } = usePageViewArea();
  const isPhonePreview = view === "phone";
  useRestorePagePlace({ area, place, isPhonePreview });
  const pageDocument = useReaderPageDocument(editor);
  const data = useLiveGadgetDataSource();
  const { choices, setChoices } = useFilterChoices(pageDocument);

  const className = isPhonePreview
    ? classes.pageReaderViewPhone
    : classes.pageReaderViewLayout;
  return (
    <div className={className}>
      <PageViewLine
        text={
          <>
            {isPhonePreview
              ? t`How the page looks on a phone.`
              : t`What readers see.`}{" "}
            <PagePreviewNotice
              dataPageId={page?.dataPageId}
              document={pageDocument}
              choices={choices}
              onShowSpot={(showBlockId) => {
                setView("edit", { showBlockId });
              }}
            />
          </>
        }
        onBack={() => {
          setView("edit");
        }}
      />
      <ReadingArea
        pageDocument={pageDocument}
        data={data}
        choices={choices}
        setChoices={setChoices}
        isPhonePreview={isPhonePreview}
        phoneLabel={isPhonePreview ? t`Phone view` : undefined}
      />
    </div>
  );
}
