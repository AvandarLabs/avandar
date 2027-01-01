/** Checks how a picture removed from its menu changes the saved layout. */
import { act, fireEvent, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { pictureFile } from "@/views/DataPageView/pictures/PictureFilesExtension/__tests__/PictureFilesExtension.fixtures";
import {
  conflictFixtureState,
  openConflictEditor,
} from "./savedPageConflictFixture";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { DataPageStore } from "@/views/DataPageView/storage/DataPageStore.types";

const TEXT: DataPageDocument.CellBlock = {
  type: "paragraph",
  id: "text",
  content: [{ type: "text", text: "Hello" }],
};
const ROW: DataPageDocument.RowBlock = {
  type: "row",
  id: "row",
  columns: [
    { id: "text-column", width: 800, blocks: [TEXT] },
    {
      id: "picture-column",
      width: 400,
      blocks: [
        {
          type: "image",
          id: "image",
          picture: { fileId: "stored.png" },
          alt: "",
        },
      ],
    },
  ],
};

it("saves only the text after removing its neighboring picture and restores the row widths with one undo", async () => {
  let revision = 1;
  const save = vi.fn<DataPageStore["save"]>(async () => {
    revision += 1;
    return { status: "saved", revision };
  });
  vi.spyOn(DataPagePictureClient, "download").mockResolvedValue(
    pictureFile("stored.png"),
  );
  await openConflictEditor({ save });
  const { editor, saving } = conflictFixtureState.session!;
  act(() => {
    editor.commands.setContent({
      type: "doc",
      content: [DataPageEditorAdapter.toEditorBlock(ROW)],
    });
  });

  fireEvent.click(
    await screen.findByRole("button", { name: /change this picture/i }),
  );
  fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
  await act(async () => {
    await saving.saveNow();
  });
  expect(save.mock.calls.at(-1)?.[0].blocks).toEqual([TEXT]);

  act(() => {
    expect(editor.commands.undo()).toBe(true);
  });
  await act(async () => {
    await saving.saveNow();
  });
  expect(save.mock.calls.at(-1)?.[0].blocks).toEqual([ROW]);
});
