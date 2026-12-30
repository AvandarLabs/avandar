import { FormatButtons } from "@/views/DataPageView/page/TextToolbar/FormatButtons";
import { LinkCard } from "@/views/DataPageView/page/TextToolbar/LinkCard";
import { LinkField } from "@/views/DataPageView/page/TextToolbar/LinkField";
import type { OpenTextToolbar } from "@/views/DataPageView/page/TextToolbar/useTextToolbar";
import type { ReactNode } from "react";

type Props = { toolbar: OpenTextToolbar };

/** A field for a link, the link at the caret, or the formatting buttons. */
export function TextToolbarContent({ toolbar }: Props): ReactNode {
  const { target, isLinkFieldOpen, onOpenLinkField, onClose } = toolbar;
  if (isLinkFieldOpen) {
    return <LinkField onDone={onClose} />;
  }
  return target.type === "link" ? (
    <LinkCard href={target.href} onChange={onOpenLinkField} />
  ) : (
    <FormatButtons onLink={onOpenLinkField} />
  );
}
