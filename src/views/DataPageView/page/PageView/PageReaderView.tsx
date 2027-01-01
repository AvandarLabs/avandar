import { useLingui } from "@lingui/react/macro";
import { useEditorState } from "@tiptap/react";
import { useLayoutEffect, useMemo } from "react";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { useLiveGadgetDataSource } from "@/views/DataPageView/gadgets/data/useLiveGadgetDataSource";
import { DataPageReader } from "@/views/DataPageView/reader/DataPageReader";
import { useFilterChoices } from "@/views/DataPageView/reader/useFilterChoices/useFilterChoices";
import { useDataPageEditorSession } from "../DataPageEditorSession";
import { PagePreviewNotice } from "./PagePreviewNotice";
import { usePageViewArea } from "./PageViewContext";
import { PageViewLine } from "./PageViewLine";
import { getViewScroller, showPagePlace } from "./pagePlace";
import classes from "./PageView.module.css";
import type { PageView } from "./PageViewContext";
import type { ReactNode } from "react";

type Props = { view: Exclude<PageView, "edit"> };

/** Shows PageViewArea's current editor document with independent filter choices. */
export function PageReaderView({ view }: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { editor, page } = useDataPageEditorSession();
  const { setView, phone, area, place } = usePageViewArea();
  const isPhonePreview = view === "phone";
  useLayoutEffect(function restoreReaderPlace() {
    const scroller = getViewScroller(area.current, isPhonePreview);
    if (scroller) {
      showPagePlace(scroller, place.current);
    }
  }, [area, place, isPhonePreview]);
  const document = useEditorState({
    editor,
    selector: ({ editor: current }) => AddLine.getCleanDoc(current.view),
    equalityFn: (previous, next) => next !== null && previous.eq(next),
  });
  const pageDocument = useMemo(() => {
    return DataPageEditorAdapter.fromEditor(document.toJSON());
  }, [document]);
  const data = useLiveGadgetDataSource();
  const { choices, setChoices } = useFilterChoices(pageDocument);
  const back = phone ? undefined : () => setView("edit");
  const description = isPhonePreview ? t`How the page looks on a phone.` : t`What readers see.`;

  return (
    <div className={isPhonePreview ? classes.phonePreview : classes.readerLayout}>
      <PageViewLine
        text={phone ? t`Open this page on a computer to edit it.` : (
          <>
            {description}{" "}
            <PagePreviewNotice
              dataPageId={page?.dataPageId}
              document={pageDocument}
              choices={choices}
              onShowSpot={(showBlockId) => {
                setView("edit", { showBlockId });
              }}
            />
          </>
        )}
        onBack={back}
      />
      <div className={isPhonePreview ? classes.phoneBackground : classes.readerLayout}>
        <div
          data-phone-view-scroll={isPhonePreview ? "" : undefined}
          className={isPhonePreview ? classes.phone : classes.readerLayout}
          role={isPhonePreview ? "region" : undefined}
          aria-label={isPhonePreview ? t`Phone view` : undefined}
          tabIndex={isPhonePreview ? 0 : undefined}
        >
          <DataPageReader
            document={pageDocument}
            data={data}
            mode="read"
            choices={choices}
            onChoicesChange={setChoices}
          />
        </div>
      </div>
    </div>
  );
}
