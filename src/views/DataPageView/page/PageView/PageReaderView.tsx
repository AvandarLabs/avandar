import { useLingui } from "@lingui/react/macro";
import { useEditorState } from "@tiptap/react";
import { useLayoutEffect, useMemo } from "react";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { useLiveGadgetDataSource } from "@/views/DataPageView/gadgets/data/useLiveGadgetDataSource";
import { DataPageReader } from "@/views/DataPageView/reader/DataPageReader";
import { useFilterChoices } from "@/views/DataPageView/reader/useFilterChoices/useFilterChoices";
import { useDataPageEditorSession } from "../DataPageEditorSession";
import { getViewScroller, showPagePlace } from "./pagePlace";
import { PagePreviewNotice } from "./PagePreviewNotice";
import classes from "./PageView.module.css";
import { usePageViewArea } from "./PageViewContext";
import { PageViewLine } from "./PageViewLine";
import type { PageView } from "./PageViewContext";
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
      const scroller = getViewScroller(area.current, isPhonePreview);
      if (scroller) {
        showPagePlace(scroller, place.current);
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

type ReaderAreaOptions = Pick<
  ReturnType<typeof useFilterChoices>,
  "choices" | "setChoices"
> & {
  pageDocument: ReturnType<typeof useReaderPageDocument>;
  data: ReturnType<typeof useLiveGadgetDataSource>;
  isPhonePreview: boolean;
  phoneLabel: string | undefined;
};

function _renderReadingArea({
  pageDocument,
  data,
  choices,
  setChoices,
  isPhonePreview,
  phoneLabel,
}: Readonly<ReaderAreaOptions>): ReactNode {
  return (
    <div
      className={
        isPhonePreview ? classes.phoneBackground : classes.readerLayout
      }
    >
      <div
        data-phone-view-scroll={isPhonePreview ? "" : undefined}
        className={isPhonePreview ? classes.phone : classes.readerLayout}
        role={isPhonePreview ? "region" : undefined}
        aria-label={phoneLabel}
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
  );
}

type ViewLineOptions = Pick<ReaderAreaOptions, "pageDocument" | "choices"> & {
  phone: boolean;
  description: string;
  prompt: string;
  dataPageId: Parameters<typeof PagePreviewNotice>[0]["dataPageId"];
  onShowSpot: (showBlockId: string) => void;
};

function _renderPageViewLine({
  phone,
  description,
  prompt,
  dataPageId,
  pageDocument,
  choices,
  onShowSpot,
}: Readonly<ViewLineOptions>): ReactNode {
  return phone ? (
    prompt
  ) : (
    <>
      {description}{" "}
      <PagePreviewNotice
        dataPageId={dataPageId}
        document={pageDocument}
        choices={choices}
        onShowSpot={onShowSpot}
      />
    </>
  );
}

/**
 * Shows PageViewArea's current editor document with independent filter choices.
 */
export function PageReaderView({ view }: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { editor, page } = useDataPageEditorSession();
  const { setView, phone, area, place } = usePageViewArea();
  const isPhonePreview = view === "phone";
  useRestorePagePlace({ area, place, isPhonePreview });
  const pageDocument = useReaderPageDocument(editor);
  const data = useLiveGadgetDataSource();
  const { choices, setChoices } = useFilterChoices(pageDocument);
  const back = phone
    ? undefined
    : () => {
        return setView("edit");
      };

  return (
    <div
      className={isPhonePreview ? classes.phonePreview : classes.readerLayout}
    >
      <PageViewLine
        text={_renderPageViewLine({
          phone,
          description: isPhonePreview
            ? t`How the page looks on a phone.`
            : t`What readers see.`,
          dataPageId: page?.dataPageId,
          pageDocument,
          choices,
          prompt: t`Open this page on a computer to edit it.`,
          onShowSpot: (showBlockId) => {
            setView("edit", { showBlockId });
          },
        })}
        onBack={back}
      />
      {_renderReadingArea({
        pageDocument,
        data,
        choices,
        setChoices,
        isPhonePreview,
        phoneLabel: isPhonePreview ? t`Phone view` : undefined,
      })}
    </div>
  );
}
