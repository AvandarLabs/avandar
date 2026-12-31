import { useLingui } from "@lingui/react/macro";
import { NodeViewWrapper } from "@tiptap/react";
import { PictureBlockContent } from "./PictureBlockContent/PictureBlockContent";
import css from "./PictureBlockView.module.css";
import { usePictureBlockEdits } from "./usePictureBlockEdits";
import { usePictureBlockUpload } from "./usePictureBlockUpload";
import type { ReactNodeViewProps } from "@tiptap/react";
import type { KeyboardEvent, ReactNode } from "react";

type Props = Pick<
  ReactNodeViewProps,
  "editor" | "node" | "getPos" | "decorations"
>;

/** Draws a picture and the author's controls inside the page editor. */
export function PictureBlockView({
  editor,
  node,
  getPos,
  decorations,
}: Props): ReactNode {
  const { t } = useLingui();
  const edits = usePictureBlockEdits({ editor, node, getPos });
  const file = usePictureBlockUpload({ editor, id: node.attrs.id });
  const status =
    file.canEdit && file.upload?.status === "working"
      ? t`Adding picture`
      : file.added
        ? t`Picture added`
        : "";
  return (
    <NodeViewWrapper
      className={css.pictureBlockView}
      contentEditable={false}
      onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key === "Escape" && !edits.opened) {
          event.stopPropagation();
          edits.onSelect();
        }
      }}
    >
      <PictureBlockContent
        node={node}
        decorations={decorations}
        edits={edits}
        file={file}
        status={status}
      />
    </NodeViewWrapper>
  );
}
