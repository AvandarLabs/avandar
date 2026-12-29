import { createElement } from "react";
import { GadgetCard } from "@/components/RichText/Gadget/GadgetCard/GadgetCard";
import {
  GadgetChip,
  UnknownGadgetChip,
} from "@/components/RichText/Gadget/GadgetChip/GadgetChip";
import { createGadgetRefFromAttrs } from "@/components/RichText/Gadget/GadgetNodes/createGadgetRefFromAttrs";
import classes from "@/components/RichText/RichTextView/RichTextView.module.css";
import { UserMentionChip } from "@/components/RichText/UserMention/UserMentionChip";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { ReactNode } from "react";

type NodeMappingEntry = (props: { node: ProseMirrorNode }) => ReactNode;

/** Static TipTap node renderers for mentions and gadget links/embeds. */
export const RICH_TEXT_NODE_MAPPING: Record<string, NodeMappingEntry> = {
  userMention: ({ node }) => {
    return createElement(UserMentionChip, {
      userId: String(node.attrs.id ?? ""),
    });
  },
  gadgetLink: ({ node }) => {
    const gadgetRef = createGadgetRefFromAttrs(node.attrs);
    return gadgetRef
      ? createElement(GadgetChip, { gadgetRef })
      : createElement(UnknownGadgetChip);
  },
  gadgetEmbed: ({ node }) => {
    const gadgetRef = createGadgetRefFromAttrs(node.attrs);
    return gadgetRef
      ? createElement(
          "div",
          { className: classes.gadgetEmbed },
          createElement(GadgetCard, { gadgetRef }),
        )
      : createElement(UnknownGadgetChip);
  },
};
