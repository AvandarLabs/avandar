import { useLingui } from "@lingui/react/macro";
import { VisuallyHidden } from "@mantine/core";
import { closeHistory } from "@tiptap/pm/history";
import { NodeViewWrapper } from "@tiptap/react";
import { useContext, useRef, useState, useSyncExternalStore } from "react";
import { isDesktop } from "$/platform/isDesktop";
import { ImageBlock } from "@/views/DataPageView/blocks/ImageBlock/ImageBlock";
import { selectDataPageBlock } from "@/views/DataPageView/editor/selectDataPageBlock";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { PictureDescription } from "@/views/DataPageView/pictures/PictureDescription/PictureDescription";
import { PictureMenu } from "@/views/DataPageView/pictures/PictureMenu/PictureMenu";
import { PictureSpot } from "@/views/DataPageView/pictures/PictureSpot/PictureSpot";
import { updatePictureBlock } from "@/views/DataPageView/pictures/updatePictureBlock/updatePictureBlock";
import css from "./PictureBlockView.module.css";
import type { ReactNodeViewProps } from "@tiptap/react";
import type { KeyboardEvent, ReactNode } from "react";

/** Draws a picture and the author's controls inside the page editor. */
export function PictureBlockView({
  editor,
  node,
  getPos,
  decorations,
}: ReactNodeViewProps): ReactNode {
  const { t } = useLingui();
  const session = useContext(DataPageEditorSessionContext);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const canEdit = editor.isEditable && !session?.isReadOnly;
  const input = useRef<HTMLInputElement>(null);
  const [opened, setOpened] = useState(false);
  const [added, setAdded] = useState(false);
  const { uploads, dataPageId, expectedAccountId } =
    editor.storage.pictureFiles;
  const {
    id,
    picture,
    alt,
    caption,
    pictureWidth,
    pictureHeight,
    isPictureLeftBehind,
  } = node.attrs;
  const upload = useSyncExternalStore(
    uploads.subscribe,
    () => {
      return uploads.get(id);
    },
    () => {
      return undefined;
    },
  );
  const choose = () => {
    input.current?.click();
  };
  const save = (
    changes: Parameters<typeof updatePictureBlock>[1]["changes"],
  ) => {
    updatePictureBlock(editor, { id, changes });
  };
  const select = () => {
    const pos = getPos();
    if (typeof pos === "number") {
      selectDataPageBlock(editor.view, pos);
    }
  };
  const unavailable = isDesktop()
    ? "desktop"
    : dataPageId === undefined
      ? "workspace"
      : undefined;
  const isDropTarget = decorations?.some((decoration) => {
    return decoration.spec.isPictureDropTarget === true;
  });
  return (
    <NodeViewWrapper
      className={css.block}
      contentEditable={false}
      onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key === "Escape" && !opened) {
          event.stopPropagation();
          select();
        }
      }}
    >
      <div
        className={css.content}
        onDragStartCapture={(event) => {
          event.preventDefault();
        }}
      >
        {canEdit && (
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (!file || !dataPageId || unavailable) {
                return;
              }
              setAdded(false);
              uploads.start({
                key: id,
                file,
                dataPageId,
                expectedAccountId,
                onStored: (stored) => {
                  const currentSession = sessionRef.current;
                  const status = currentSession?.saving?.getSnapshot().status;
                  if (
                    currentSession?.isReadOnly ||
                    status === "stale" ||
                    status === "refused"
                  ) {
                    return;
                  }
                  const pending = editor.storage.pictureFiles.pendingAdditions;
                  const applied = updatePictureBlock(editor, {
                    id,
                    changes: {
                      picture: { fileId: stored.fileId },
                      width: stored.width,
                      height: stored.height,
                    },
                    isPartOfAdding: pending?.has(id) ?? false,
                  });
                  if (applied) {
                    pending?.delete(id);
                    setAdded(true);
                  }
                },
              });
            }}
          />
        )}
        <VisuallyHidden role="status">
          {canEdit && upload?.status === "working"
            ? t`Adding picture`
            : added
              ? t`Picture added`
              : ""}
        </VisuallyHidden>
        <div className={css.frame}>
          {canEdit && upload?.status === "working" ? (
            <PictureSpot onChoose={choose} upload={upload} />
          ) : picture ? (
            <>
              <ImageBlock
                block={{
                  type: "image",
                  id,
                  picture,
                  alt: alt ?? "",
                  caption: caption ?? undefined,
                  width: pictureWidth ?? undefined,
                  height: pictureHeight ?? undefined,
                }}
              />
              {canEdit && (
                <PictureMenu
                  unavailable={unavailable}
                  opened={opened}
                  onClose={() => {
                    setOpened(false);
                  }}
                  onChoose={() => {
                    setOpened(false);
                    choose();
                  }}
                  onRemove={() => {
                    const pos = getPos();
                    if (typeof pos === "number" && editor.isEditable) {
                      editor.view.dispatch(
                        closeHistory(
                          editor.state.tr.delete(pos, pos + node.nodeSize),
                        ),
                      );
                    }
                  }}
                  alt={alt ?? ""}
                  caption={caption ?? ""}
                  onAlt={(value) => {
                    save({ alt: value });
                  }}
                  onCaption={(value) => {
                    save({ caption: value });
                  }}
                >
                  <button
                    className={css.change}
                    type="button"
                    aria-label={t`Change this picture`}
                    onClick={() => {
                      select();
                      setOpened(true);
                    }}
                  />
                </PictureMenu>
              )}
              {canEdit &&
                (upload?.status === "failed" ||
                  upload?.status === "refused") && (
                  <div className={css.error}>
                    {upload.status === "failed" ? (
                      <>
                        <span>{t`The picture was not added.`}</span>{" "}
                        <button
                          type="button"
                          onClick={() => {
                            uploads.tryAgain(id);
                          }}
                        >{t`Try again`}</button>
                      </>
                    ) : upload.reason === "wrong_type" ? (
                      t`Use a PNG, JPEG or WebP picture`
                    ) : upload.reason === "too_large" ? (
                      t`This picture is too large. Use one under 50 MB`
                    ) : (
                      t`We couldn't read this picture. Try another one`
                    )}
                  </div>
                )}
            </>
          ) : canEdit ? (
            <PictureSpot
              onChoose={choose}
              onRetry={() => {
                uploads.tryAgain(id);
              }}
              upload={upload}
              unavailable={unavailable}
              isLeftBehind={isPictureLeftBehind}
              isDropTarget={isDropTarget}
            />
          ) : null}
        </div>
        {canEdit && (
          <PictureDescription
            onEscape={select}
            value={alt ?? ""}
            onSave={(value) => {
              if (value !== (alt ?? "")) {
                save({ alt: value });
              }
            }}
          />
        )}
      </div>
    </NodeViewWrapper>
  );
}
