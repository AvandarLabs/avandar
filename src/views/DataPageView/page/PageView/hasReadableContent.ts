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

  return DataPageDocument.getBlocksInReadingOrder(readable).some((block) => {
    switch (block.type) {
      case "paragraph":
      case "heading":
        return !EmptySpots.isBlankLine(block.content);
      case "quote":
        return (
          !EmptySpots.isBlankLine(block.content) || Boolean(block.cite?.trim())
        );
      case "list":
        return _hasListText(block.list);
      case "code":
        return Boolean(block.code.trim());
      case "container":
        return Boolean(block.title?.trim());
      case "image":
      case "gadget":
        return true;
      case "divider":
      case "row":
      case "canvas":
      case "unknown":
        return false;
    }
  });
}
