/** Checks picture history when a block moves before a file is chosen. */
import { act, fireEvent, screen } from "@testing-library/react";
import { closeHistory } from "@tiptap/pm/history";
import { beforeEach, expect, it, vi } from "vitest";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { BlockMoves } from "@/views/DataPageView/layout/BlockMoves/BlockMoves";
import {
  dragFiles,
  pictureFile,
} from "@/views/DataPageView/pictures/PictureFilesExtension/__tests__/PictureFilesExtension.fixtures";
import { choosePictureReplacement } from "./pictureInteractions.fixtures";
import {
  conflictFixtureState,
  openConflictEditor,
} from "./savedPageConflictFixture";
import type { DataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type { DataPageStore } from "@/views/DataPageView/storage/DataPageStore.types";
import type { Editor } from "@tiptap/core";
import type { Mock } from "vitest";

const FIRST_FILE_ID = "61616161-1234-4234-a000-000000000000.png";
const SECOND_FILE_ID = "62626262-1234-4234-a000-000000000000.png";
const STORED_PICTURE = {
  picture: { fileId: FIRST_FILE_ID },
  pictureWidth: 20,
  pictureHeight: 30,
};

beforeEach(() => {
  vi.spyOn(DataPagePictureClient, "upload").mockResolvedValue({
    status: "stored",
    fileId: FIRST_FILE_ID,
    width: 20,
    height: 30,
  });
  vi.spyOn(DataPagePictureClient, "download").mockResolvedValue(
    pictureFile("stored.png"),
  );
});

async function _openEditor(): Promise<{
  editor: Editor;
  saving: DataPageEditorSession["saving"];
  save: Mock<DataPageStore["save"]>;
}> {
  let revision = 1;
  const save = vi.fn<DataPageStore["save"]>(async () => {
    revision += 1;
    return { status: "saved", revision };
  });
  await openConflictEditor({ save });
  const { editor, saving } = conflictFixtureState.session!;
  act(() => {
    editor.commands.insertContent("Line");
  });
  return { editor, saving, save };
}

async function _insertMenuSpot(editor: Editor): Promise<void> {
  act(() => {
    AddLine.open(editor.view, 0);
  });
  act(() => {
    editor.view.dispatch(editor.state.tr.insertText("picture"));
  });
  fireEvent.click(await screen.findByRole("option", { name: /picture/i }));
}

function _moveSpot(
  options: Readonly<{ editor: Editor; beside?: boolean }>,
): void {
  const { editor, beside = false } = options;
  act(() => {
    const tr = closeHistory(editor.state.tr);
    const position = tr.doc.content.size - tr.doc.lastChild!.nodeSize;
    const moved = beside
      ? BlockMoves.placeBesidePrevious(tr, position)
      : BlockMoves.moveBlockVertically(tr, { position, offset: -1 });
    expect(moved).toBe(true);
    editor.view.dispatch(tr);
  });
}

async function _chooseFile(
  options: Readonly<{ editor: Editor; fileName: string }>,
): Promise<void> {
  const { editor, fileName } = options;
  await screen.findByRole("button", { name: /choose a picture/i });
  await act(async () => {
    fireEvent.change(editor.view.dom.querySelector("input[type=file]")!, {
      target: { files: [pictureFile(fileName)] },
    });
    await editor.storage.pictureFiles.uploads.waitUntilIdle();
  });
}

function _undo(editor: Editor): void {
  act(() => {
    expect(editor.commands.undo()).toBe(true);
  });
}

function _redo(editor: Editor): void {
  act(() => {
    expect(editor.commands.redo()).toBe(true);
  });
}

it.each([
  { move: "up", beside: false },
  { move: "beside text", beside: true },
])(
  "saves the chosen picture in its original place after undoing a move $move",
  async ({ beside }) => {
    const { editor, saving, save } = await _openEditor();
    await _insertMenuSpot(editor);
    const id = editor.state.doc.lastChild!.attrs.id;
    _moveSpot({ editor, beside });
    await _chooseFile({ editor, fileName: "first.png" });
    await act(async () => {
      await saving.saveNow();
    });

    _undo(editor);
    await act(async () => {
      await saving.saveNow();
    });
    expect(editor.state.doc.firstChild?.textContent).toBe("Line");
    expect(editor.state.doc.lastChild?.attrs).toMatchObject({
      id,
      ...STORED_PICTURE,
    });
    expect(save.mock.calls.at(-1)?.[0].blocks[1]).toMatchObject({
      id,
      type: "image",
      picture: { fileId: FIRST_FILE_ID },
      width: 20,
      height: 30,
    });
    expect(DataPagePictureClient.upload).toHaveBeenCalledOnce();
  },
);

it("restores the chosen picture on each redo of its insertion and earlier move", async () => {
  const { editor } = await _openEditor();
  await _insertMenuSpot(editor);
  const id = editor.state.doc.lastChild!.attrs.id;
  _moveSpot({ editor });
  await _chooseFile({ editor, fileName: "first.png" });

  _undo(editor);
  _undo(editor);
  expect(editor.state.doc.childCount).toBe(1);
  expect(editor.state.doc.firstChild?.textContent).toBe("Line");
  _redo(editor);
  expect(editor.state.doc.lastChild?.attrs).toMatchObject({
    id,
    ...STORED_PICTURE,
  });
  _redo(editor);
  expect(editor.state.doc.firstChild?.attrs).toMatchObject({
    id,
    ...STORED_PICTURE,
  });
  expect(DataPagePictureClient.upload).toHaveBeenCalledOnce();
});

it("keeps the successful picture after undoing a move made after a refusal", async () => {
  const { editor } = await _openEditor();
  vi.mocked(DataPagePictureClient.upload).mockResolvedValueOnce({
    status: "refused",
    reason: "wrong_type",
  });
  await _insertMenuSpot(editor);
  const id = editor.state.doc.lastChild!.attrs.id;
  await _chooseFile({ editor, fileName: "refused.png" });
  expect(editor.storage.pictureFiles.uploads.get(id)).toMatchObject({
    status: "refused",
  });
  _moveSpot({ editor });
  await _chooseFile({ editor, fileName: "accepted.png" });

  _undo(editor);
  expect(editor.state.doc.lastChild?.attrs).toMatchObject({
    id,
    ...STORED_PICTURE,
  });
  expect(DataPagePictureClient.upload).toHaveBeenCalledTimes(2);
});

it("keeps the first picture when undoing its replacement and earlier move", async () => {
  const { editor } = await _openEditor();
  await _insertMenuSpot(editor);
  const id = editor.state.doc.lastChild!.attrs.id;
  _moveSpot({ editor });
  await _chooseFile({ editor, fileName: "first.png" });
  vi.mocked(DataPagePictureClient.upload).mockResolvedValueOnce({
    status: "stored",
    fileId: SECOND_FILE_ID,
    width: 40,
    height: 50,
  });
  await choosePictureReplacement(editor.view.dom);
  await act(async () => {
    await editor.storage.pictureFiles.uploads.waitUntilIdle();
  });
  expect(editor.state.doc.firstChild?.attrs.picture).toEqual({
    fileId: SECOND_FILE_ID,
  });

  _undo(editor);
  expect(editor.state.doc.firstChild?.attrs).toMatchObject({
    id,
    ...STORED_PICTURE,
  });
  _undo(editor);
  expect(editor.state.doc.lastChild?.attrs).toMatchObject({
    id,
    ...STORED_PICTURE,
  });
});

it("undoes a drop and then a chooser fill independently of the earlier move", async () => {
  const { editor } = await _openEditor();
  await _insertMenuSpot(editor);
  const id = editor.state.doc.lastChild!.attrs.id;
  _moveSpot({ editor });
  const target = await screen.findByRole("button", {
    name: /choose a picture/i,
  });
  await act(async () => {
    dragFiles({
      target,
      name: "drop",
      files: [pictureFile("dropped.png")],
      x: 0,
      y: 0,
    });
    await editor.storage.pictureFiles.uploads.waitUntilIdle();
  });
  expect(editor.state.doc.firstChild?.attrs).toMatchObject({
    id,
    ...STORED_PICTURE,
  });
  _undo(editor);
  expect(editor.state.doc.firstChild?.attrs).toMatchObject({
    id,
    picture: null,
  });

  await _chooseFile({ editor, fileName: "chosen.png" });
  expect(editor.state.doc.firstChild?.attrs).toMatchObject({
    id,
    ...STORED_PICTURE,
  });
  _undo(editor);
  expect(editor.state.doc.firstChild?.attrs).toMatchObject({
    id,
    picture: null,
  });
});

it("undoes a chooser fill to a preexisting spot without undoing its move", async () => {
  const { editor } = await _openEditor();
  const id = "existing-picture";
  act(() => {
    editor.commands.insertContentAt(editor.state.doc.content.size, {
      type: "image",
      attrs: { id, picture: null, alt: "" },
    });
  });
  _moveSpot({ editor });
  await _chooseFile({ editor, fileName: "chosen.png" });
  expect(editor.state.doc.firstChild?.attrs).toMatchObject({
    id,
    ...STORED_PICTURE,
  });

  _undo(editor);
  expect(editor.state.doc.firstChild?.attrs).toMatchObject({
    id,
    picture: null,
  });
});
