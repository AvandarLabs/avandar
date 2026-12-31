/** Checks that a header and a same-named body block own separate uploads. */
import { act, fireEvent, waitFor, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import {
  getDataPageAttribute,
  setDataPageAttribute,
} from "@/views/DataPageView/editor/dataPageAttributes";
import { pictureFile } from "@/views/DataPageView/pictures/PictureFilesExtension/__tests__/PictureFilesExtension.fixtures";
import {
  conflictFixtureState,
  openConflictEditor,
} from "./savedPageConflictFixture";

type UploadResult = Awaited<ReturnType<typeof DataPagePictureClient.upload>>;

function _choose({
  input,
  file,
}: {
  input: HTMLInputElement;
  file: File;
}): void {
  fireEvent.change(input, { target: { files: [file] } });
}

function _preview(container: HTMLElement): string | null | undefined {
  return container.querySelector('[aria-busy="true"] img')?.getAttribute("src");
}

it.each(["cover", "logo"] as const)(
  "keeps %s and the matching body ID independent through replacement, retries and discard",
  async (part) => {
    const firstBody = Promise.withResolvers<UploadResult>();
    const firstHeader = Promise.withResolvers<UploadResult>();
    const retriedBody = Promise.withResolvers<UploadResult>();
    const originalFileId = "61616161-1234-4234-a000-000000000001.png";
    const headerFileId = "61616161-1234-4234-a000-000000000000.png";
    const upload = vi
      .spyOn(DataPagePictureClient, "upload")
      .mockReturnValueOnce(firstBody.promise)
      .mockReturnValueOnce(firstHeader.promise)
      .mockReturnValueOnce(retriedBody.promise)
      .mockResolvedValueOnce({
        status: "stored",
        fileId: headerFileId,
        width: 20,
        height: 20,
      });
    vi.spyOn(DataPagePictureClient, "download").mockResolvedValue(
      pictureFile("stored.png"),
    );
    vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
      return blob instanceof File ? `blob:${blob.name}` : "blob:stored";
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    await openConflictEditor({
      save: async () => {
        return { status: "saved", revision: 2 };
      },
    });
    const { editor } = conflictFixtureState.session!;
    const id = `header-${part}`;
    act(() => {
      setDataPageAttribute(editor, {
        name: "header",
        value: {
          ...getDataPageAttribute(editor.state, "header"),
          [part]: { picture: { fileId: originalFileId }, alt: "Header image" },
        },
      });
      editor.commands.insertContentAt(0, {
        type: "image",
        attrs: { id, picture: { fileId: originalFileId }, alt: "Body image" },
      });
    });
    const header = document.querySelector("header")!;
    const body = editor.view.dom.querySelector<HTMLElement>(
      `[data-tile-id="${id}"]`,
    )!;
    const bodyFile = pictureFile("body.png");
    const headerFile = pictureFile("header.png");
    _choose({
      input: body.querySelector('input[type="file"]')!,
      file: bodyFile,
    });
    await waitFor(() => {
      expect(upload).toHaveBeenCalledOnce();
    });
    expect(_preview(body)).toBe("blob:body.png");
    expect(_preview(header)).toBeUndefined();

    _choose({
      input: header.querySelector(
        `input[data-header-picture-input="${part}"]`,
      )!,
      file: headerFile,
    });
    expect(_preview(body)).toBe("blob:body.png");
    expect(_preview(header)).toBe("blob:header.png");

    await act(async () => {
      firstBody.reject(new Error("body transfer interrupted"));
    });
    fireEvent.click(
      await within(body).findByRole("button", { name: "Try again" }),
    );
    expect(_preview(body)).toBe("blob:body.png");
    expect(_preview(header)).toBe("blob:header.png");

    await act(async () => {
      firstHeader.reject(new Error("header transfer interrupted"));
    });
    fireEvent.click(
      await within(header).findByRole("button", { name: "Try again" }),
    );
    expect(_preview(body)).toBe("blob:body.png");
    expect(_preview(header)).toBe("blob:header.png");

    act(() => {
      editor.commands.deleteRange({
        from: 0,
        to: editor.state.doc.firstChild!.nodeSize,
      });
    });
    expect(editor.view.dom.querySelector(`[data-tile-id="${id}"]`)).toBeNull();
    expect(_preview(header)).toBe("blob:header.png");
    await act(async () => {
      retriedBody.resolve({
        status: "stored",
        fileId: "discarded.png",
        width: 20,
        height: 20,
      });
      await editor.storage.pictureFiles.uploads.waitUntilIdle();
    });
    expect(
      upload.mock.calls.map(([options]) => {
        return options.file;
      }),
    ).toEqual([bodyFile, headerFile, bodyFile, headerFile]);
    expect(getDataPageAttribute(editor.state, "header")[part]).toEqual({
      picture: { fileId: headerFileId },
      alt: "Header image",
    });
    expect(_preview(header)).toBeUndefined();
  },
);
