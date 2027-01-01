import { act, fireEvent } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import { cleanupHeaderPicturesFixtures, createHeaderPicturesFixture } from "@/views/DataPageView/__tests__/headerPictures.fixtures";
import { getDataPageAttribute } from "@/views/DataPageView/editor/dataPageAttributes";
import { DataPageTemplates } from "@/views/DataPageView/templates/DataPageTemplates";
import { applyTemplate } from "./applyTemplate";

afterEach(cleanupHeaderPicturesFixtures);

it("keeps an outstanding logo upload through an article template", async () => {
  const pending = Promise.withResolvers<Awaited<ReturnType<typeof DataPagePictureClient.upload>>>();
  const upload = vi.spyOn(DataPagePictureClient, "upload").mockReturnValue(pending.promise);
  try {
    const { editor, storage, start, view } = createHeaderPicturesFixture({ header: { title: "Title", author: "Author", logo: { picture: null, alt: "" } } });
    start.mockRestore();
    const input = view.container.querySelector<HTMLInputElement>('input[data-header-picture-input="logo"]')!;
    fireEvent.change(input, { target: { files: [new File(["x"], "x.png", { type: "image/png" })] } });
    act(() => applyTemplate(editor, { template: DataPageTemplates[2]!, translate: ({ message }) => message ?? "" }));
    await act(async () => { pending.resolve({ status: "stored", fileId: "uploaded", width: 1, height: 1 }); await storage.uploads.waitUntilIdle(); });
    expect(getDataPageAttribute(editor.state, "header").logo?.picture).toEqual({ fileId: "uploaded" });
    expect(upload).toHaveBeenCalledTimes(1);
  } finally { pending.resolve({ status: "refused", reason: "wrong_type" }); upload.mockRestore(); }
});

it("retains a failed logo and retries it after applying an article", async () => {
  const upload = vi.spyOn(DataPagePictureClient, "upload").mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ status: "stored", fileId: "retried", width: 1, height: 1 });
  try {
    const { editor, storage, start, view } = createHeaderPicturesFixture({ header: { title: "Title", author: "Author", logo: { picture: null, alt: "" } } });
    start.mockRestore();
    const input = view.container.querySelector<HTMLInputElement>('input[data-header-picture-input="logo"]')!;
    fireEvent.change(input, { target: { files: [new File(["x"], "x.png", { type: "image/png" })] } });
    await act(async () => { await storage.uploads.waitUntilIdle(); });
    act(() => applyTemplate(editor, { template: DataPageTemplates[2]!, translate: ({ message }) => message ?? "" }));
    fireEvent.click(view.getByRole("button", { name: "Try again" }));
    await act(async () => { await storage.uploads.waitUntilIdle(); });
    expect(getDataPageAttribute(editor.state, "header").logo?.picture).toEqual({ fileId: "retried" });
    expect(upload).toHaveBeenCalledTimes(2);
  } finally { upload.mockRestore(); }
});
