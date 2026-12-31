import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { isDesktop } from "$/platform/isDesktop";
import { DataPageImage } from "@/views/DataPageView/blocks/DataPageImage/DataPageImage";
import {
  getDataPageAttribute,
  setDataPageAttribute,
} from "@/views/DataPageView/editor/dataPageAttributes";
import {
  useDataPageAttribute,
  useDataPageEditorSession,
} from "@/views/DataPageView/page/DataPageEditorSession";
import { PictureDescription } from "@/views/DataPageView/pictures/PictureDescription/PictureDescription";
import { PictureMenu } from "@/views/DataPageView/pictures/PictureMenu/PictureMenu";
import { PictureSpot } from "@/views/DataPageView/pictures/PictureSpot/PictureSpot";
import css from "./HeaderPicture.module.css";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { Editor } from "@tiptap/core";
import type { ReactNode } from "react";

type Props = { part: "cover" | "logo"; mode: "add" | "slot" };

function _setHeaderPicture(
  editor: Editor,
  part: Props["part"],
  value: DataPageDocument.HeaderPicture | undefined,
): void {
  const { [part]: _previous, ...rest } = getDataPageAttribute(
    editor.state,
    "header",
  );
  setDataPageAttribute(editor, {
    name: "header",
    value: value === undefined ? rest : { ...rest, [part]: value },
  });
}

/** Displays a header picture and its author controls. */
export function HeaderPicture({ part, mode }: Props): ReactNode {
  const { t } = useLingui();
  const session = useDataPageEditorSession();
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const { editor, isReadOnly } = session;
  const value = useDataPageAttribute("header")[part];
  const revision = useRef(0);
  useEffect(() => {
    const onTransaction = ({
      transaction,
    }: {
      transaction: import("@tiptap/pm/state").Transaction;
    }) => {
      const before = transaction.before.attrs.header?.[part];
      const after = transaction.doc.attrs.header?.[part];
      if (
        JSON.stringify(before?.picture) !== JSON.stringify(after?.picture) ||
        (before === undefined) !== (after === undefined)
      ) {
        revision.current += 1;
      }
    };
    editor.on("transaction", onTransaction);
    return () => {
      editor.off("transaction", onTransaction);
    };
  }, [editor, part]);
  const input = useRef<HTMLInputElement>(null);
  const [opened, setOpened] = useState(false);
  const storage = editor.storage.pictureFiles;
  const uploads = storage?.uploads;
  const upload = useSyncExternalStore(
    uploads?.subscribe ??
      (() => {
        return () => {};
      }),
    () => {
      return uploads?.get(`header-${part}`);
    },
    () => {
      return undefined;
    },
  );
  const unavailable = isDesktop()
    ? "desktop"
    : !storage?.dataPageId
      ? "workspace"
      : undefined;
  const editable = !isReadOnly && editor.isEditable;
  const choose = () => {
    input.current?.click();
  };
  const saveAlt = (alt: string) => {
    const current = getDataPageAttribute(editor.state, "header")[part];
    if (
      current &&
      editor.isEditable &&
      !sessionRef.current.isReadOnly &&
      current.alt !== alt
    ) {
      _setHeaderPicture(editor, part, { ...current, alt });
    }
  };
  const remove = () => {
    if (editor.isEditable && !sessionRef.current.isReadOnly) {
      uploads?.discard(`header-${part}`);
      _setHeaderPicture(editor, part, undefined);
    }
    setOpened(false);
  };
  const label = part === "cover" ? t`Add a cover picture` : t`Add a logo`;
  const hasPendingSlot = value === undefined && upload !== undefined;
  if (
    (mode === "add" && (value !== undefined || hasPendingSlot)) ||
    (mode === "slot" && value === undefined && !hasPendingSlot) ||
    (isReadOnly && !value?.picture)
  ) {
    return null;
  }
  return (
    <>
      {editable && (
        <input
          data-header-picture-input={part}
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (!file || !storage?.dataPageId || unavailable || !uploads) {
              return;
            }
            const { dataPageId, expectedAccountId } = storage;
            const initialRevision = revision.current;
            uploads.start({
              key: `header-${part}`,
              file,
              dataPageId,
              expectedAccountId,
              onStored: ({ fileId }) => {
                const currentSession = sessionRef.current;
                const status = currentSession.saving?.getSnapshot().status;
                if (
                  editor.isDestroyed ||
                  !editor.isEditable ||
                  currentSession.isReadOnly ||
                  status === "stale" ||
                  status === "refused" ||
                  storage.dataPageId !== dataPageId ||
                  storage.expectedAccountId !== expectedAccountId ||
                  revision.current !== initialRevision
                ) {
                  return;
                }
                _setHeaderPicture(editor, part, {
                  picture: { fileId },
                  alt:
                    getDataPageAttribute(editor.state, "header")[part]?.alt ??
                    "",
                });
              },
            });
          }}
        />
      )}
      {value === undefined && !hasPendingSlot ? (
        editable && (
          <Button
            className={css.add}
            variant="subtle"
            color="neutral"
            size="compact-sm"
            leftSection={<IconPlus size={14} aria-hidden />}
            onClick={choose}
            disabled={unavailable !== undefined}
          >
            {label}
          </Button>
        )
      ) : (
        <div className={part === "cover" ? css.cover : css.logo}>
          {editable && upload && (upload.status === "working" || !value) ? (
            <PictureSpot
              canDrop={false}
              onChoose={choose}
              upload={upload}
              unavailable={unavailable}
              onRetry={() => {
                uploads?.tryAgain(`header-${part}`);
              }}
            />
          ) : value?.picture ? (
            <div className={css.frame}>
              <DataPageImage
                picture={value.picture}
                alt={value.alt}
                fit={part === "cover" ? "cover" : "contain"}
                className={css.picture}
                isOptional={isReadOnly}
                onMissingClick={editable ? choose : undefined}
              />
              {editable && (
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
                  onRemove={remove}
                  alt={value.alt}
                  onAlt={saveAlt}
                >
                  <button
                    className={css.change}
                    type="button"
                    aria-label={t`Change this picture`}
                    onClick={() => {
                      setOpened(true);
                    }}
                  />
                </PictureMenu>
              )}
            </div>
          ) : editable ? (
            <PictureSpot
              canDrop={false}
              onChoose={choose}
              upload={upload}
              unavailable={unavailable}
              onRetry={() => {
                uploads?.tryAgain(`header-${part}`);
              }}
            />
          ) : null}
          {editable && value && !value.picture && (
            <Button
              variant="subtle"
              color="danger"
              size="compact-sm"
              onClick={remove}
            >
              <Trans>Remove</Trans>
            </Button>
          )}
          {editable && value?.picture && upload?.status === "failed" && (
            <div className={css.error}>
              <Trans>The picture was not added.</Trans>{" "}
              <button
                type="button"
                onClick={() => {
                  uploads?.tryAgain(`header-${part}`);
                }}
              >
                <Trans>Try again</Trans>
              </button>
            </div>
          )}
          {editable && value?.picture && upload?.status === "refused" && (
            <div className={css.error}>
              {upload.reason === "wrong_type" ? (
                <Trans>Use a PNG, JPEG or WebP picture</Trans>
              ) : upload.reason === "too_large" ? (
                <Trans>This picture is too large. Use one under 50 MB</Trans>
              ) : (
                <Trans>We couldn't read this picture. Try another one</Trans>
              )}
            </div>
          )}
          {editable && value && (
            <PictureDescription value={value.alt} onSave={saveAlt} />
          )}
        </div>
      )}
    </>
  );
}
