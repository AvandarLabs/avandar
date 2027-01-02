import { match, P } from "ts-pattern";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { EmptySpots } from "$/models/DataPage/reader/EmptySpots/EmptySpots";
import { makeReaderDocument } from "$/models/DataPage/reader/makeReaderDocument/makeReaderDocument";

function _hasListText(list: Readonly<DataPageDocument.List>): boolean {
  return list.items.some((item) => {
    return (
      !EmptySpots.isBlankLine(item.content) || item.lists?.some(_hasListText)
    );
  });
}

/** Whether PagePreviewNotice has anything to show beyond the page title. */
export function hasReadableContent(
  document: Readonly<DataPageDocument.T>,
): boolean {
  const readable = makeReaderDocument(document);
  const { subtitle, author, date, cover, logo } = readable.header;
  if (subtitle || author || date || cover || logo) {
    return true;
  }

  return DataPageDocument.getBlocksInReadingOrder(readable).some(
    (inputBlock) => {
      return match(inputBlock)
        .with({ type: P.union("paragraph", "heading") }, (block) => {
          return !EmptySpots.isBlankLine(block.content);
        })
        .with({ type: "quote" }, (block) => {
          return (
            !EmptySpots.isBlankLine(block.content) ||
            Boolean(block.cite?.trim())
          );
        })
        .with({ type: "list" }, (block) => {
          return _hasListText(block.list);
        })
        .with({ type: "code" }, (block) => {
          return Boolean(block.code.trim());
        })
        .with({ type: "container" }, (block) => {
          return Boolean(block.title?.trim());
        })
        .with({ type: P.union("image", "gadget") }, () => {
          return true;
        })
        .with({ type: P.union("divider", "row", "canvas", "unknown") }, () => {
          return false;
        })
        .exhaustive();
    },
  );
}
