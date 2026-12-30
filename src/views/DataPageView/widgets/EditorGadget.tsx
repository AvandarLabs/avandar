import { memo } from "react";
import { GadgetFrame } from "@/views/DataPageView/gadgets/GadgetFrame/GadgetFrame";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { GadgetBlockChanges } from "@/views/DataPageView/widgets/updateGadgetBlock";

type Props = {
  block: DataPageDocument.GadgetBlock;

  /** Changes this gadget's block as one undo step. */
  onChange: (changes: GadgetBlockChanges) => void;
};

/**
 * One gadget as the editor shows it. It is drawn again only when its own block
 * changes, not when someone types elsewhere on the page.
 */
export const EditorGadget = memo(function EditorGadget({ block }: Props) {
  return <GadgetFrame block={block} />;
});
