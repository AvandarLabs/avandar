import { DataPageReader } from "@/views/DataPageView/reader/DataPageReader/DataPageReader";
import classes from "./ReadingArea.module.css";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { useLiveGadgetDataSource } from "@/views/DataPageView/gadgets/data/useLiveGadgetDataSource";
import type { useFilterChoices } from "@/views/DataPageView/reader/useFilterChoices/useFilterChoices";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useFilterChoices>,
  "choices" | "setChoices"
> & {
  pageDocument: DataPageDocument.T;
  data: ReturnType<typeof useLiveGadgetDataSource>;
  isPhonePreview: boolean;
  phoneLabel: string | undefined;
};

/** Places the page drawing within PageReaderView's selected viewport. */
export function ReadingArea({
  pageDocument,
  data,
  choices,
  setChoices,
  isPhonePreview,
  phoneLabel,
}: Readonly<Props>): ReactNode {
  return (
    <div
      className={
        isPhonePreview
          ? classes.readingAreaPhoneBackground
          : classes.readingAreaLayout
      }
    >
      <div
        data-phone-view-scroll={isPhonePreview ? "" : undefined}
        className={
          isPhonePreview ? classes.readingAreaPhone : classes.readingAreaLayout
        }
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
