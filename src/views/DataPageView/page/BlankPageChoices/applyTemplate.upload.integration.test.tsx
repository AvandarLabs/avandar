import { act, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DataPagePictureClient } from "@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient";
import { cleanupHeaderPicturesFixtures, createHeaderPicturesFixture } from "@/views/DataPageView/__tests__/headerPictures.fixtures";
import { redo, undo } from "@tiptap/pm/history";
import { getDataPageAttribute, setDataPageAttribute } from "@/views/DataPageView/editor/dataPageAttributes";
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


it.each(["pending", "failed"] as const)("discards an undone %s cover before Article adds a new slot", async (status) => {
  const pending = Promise.withResolvers<Awaited<ReturnType<typeof DataPagePictureClient.upload>>>();
  const upload = vi.spyOn(DataPagePictureClient, "upload");
  if (status === "pending") upload.mockReturnValueOnce(pending.promise);
  else upload.mockRejectedValueOnce(new Error("offline"));
  upload.mockResolvedValueOnce({ status: "stored", fileId: "new-cover", width: 1, height: 1 });
  try {
    const { editor, storage, start, view } = createHeaderPicturesFixture({ header: { title: "Title", author: "Author" }, withChoices: true });
    start.mockRestore();
    act(() => setDataPageAttribute(editor, { name: "header", value: { title: "Title", author: "Author", cover: { picture: null, alt: "" } } }));
    const input = view.container.querySelector<HTMLInputElement>('input[data-header-picture-input="cover"]')!;
    fireEvent.change(input, { target: { files: [new File(["x"], "old.png", { type: "image/png" })] } });
    if (status === "pending") await waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
    if (status === "failed") await act(async () => { await storage.uploads.waitUntilIdle(); });
    act(() => { expect(undo(editor.state, editor.view.dispatch)).toBe(true); });
    expect(view.queryByLabelText("Adding picture")).toBeNull();
    expect(view.queryByRole("button", { name: "Try again" })).toBeNull();
    fireEvent.click(view.getByRole("button", { name: /Article or blog post/ }));
    expect(view.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(storage.uploads.getWorkingCount()).toBe(0);
    pending.resolve({ status: "stored", fileId: "old-cover", width: 1, height: 1 });
    const newInput = view.container.querySelector<HTMLInputElement>('input[data-header-picture-input="cover"]')!;
    fireEvent.change(newInput, { target: { files: [new File(["y"], "new.png", { type: "image/png" })] } });
    await act(async () => { await storage.uploads.waitUntilIdle(); });
    expect(getDataPageAttribute(editor.state, "header").cover?.picture).toEqual({ fileId: "new-cover" });
  } finally { pending.resolve({ status: "refused", reason: "wrong_type" }); upload.mockRestore(); }
});

it.each(["Blank", "Article or blog post"])("keeps a pending logo visible through choosing %s", async (choice) => {
  const pending = Promise.withResolvers<Awaited<ReturnType<typeof DataPagePictureClient.upload>>>();
  const upload = vi.spyOn(DataPagePictureClient, "upload").mockReturnValue(pending.promise);
  try {
    const { editor, storage, start, view } = createHeaderPicturesFixture({ header: { title: "Title", author: "Author", logo: { picture: null, alt: "" } }, withChoices: true });
    start.mockRestore();
    fireEvent.change(view.container.querySelector<HTMLInputElement>('input[data-header-picture-input="logo"]')!, { target: { files: [new File(["x"], "logo.png", { type: "image/png" })] } });
    expect(storage.uploads.getWorkingCount()).toBe(1);
    expect(view.getByLabelText("Adding picture")).toBeTruthy();
    const before = editor.getJSON();
    fireEvent.click(view.getByRole("button", { name: new RegExp(choice) }));
    if (choice === "Blank") expect(editor.getJSON()).toEqual(before);
    expect(view.getByLabelText("Adding picture")).toBeTruthy();
    expect(storage.uploads.getWorkingCount()).toBe(1);
    await act(async () => { pending.resolve({ status: "stored", fileId: "logo", width: 1, height: 1 }); await storage.uploads.waitUntilIdle(); });
    expect(getDataPageAttribute(editor.state, "header").logo?.picture).toEqual({ fileId: "logo" });
    expect(upload).toHaveBeenCalledTimes(1);
  } finally { pending.resolve({ status: "refused", reason: "wrong_type" }); upload.mockRestore(); }
});

it("retries a failed logo after choosing Article", async () => {
  const upload = vi.spyOn(DataPagePictureClient, "upload").mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ status: "stored", fileId: "logo", width: 1, height: 1 });
  try {
    const { editor, storage, start, view } = createHeaderPicturesFixture({ header: { title: "Title", author: "Author", logo: { picture: null, alt: "" } }, withChoices: true });
    start.mockRestore();
    fireEvent.change(view.container.querySelector<HTMLInputElement>('input[data-header-picture-input="logo"]')!, { target: { files: [new File(["x"], "logo.png", { type: "image/png" })] } });
    await act(async () => { await storage.uploads.waitUntilIdle(); });
    fireEvent.click(view.getByRole("button", { name: /Article or blog post/ }));
    fireEvent.click(view.getByRole("button", { name: "Try again" }));
    await act(async () => { await storage.uploads.waitUntilIdle(); });
    expect(getDataPageAttribute(editor.state, "header").logo?.picture).toEqual({ fileId: "logo" });
  } finally { upload.mockRestore(); }
});


it("keeps an upload alive when only its alt text changes", async () => {
  const pending = Promise.withResolvers<Awaited<ReturnType<typeof DataPagePictureClient.upload>>>();
  const upload = vi.spyOn(DataPagePictureClient, "upload").mockReturnValue(pending.promise);
  try {
    const { editor, storage, start, view } = createHeaderPicturesFixture({ header: { title: "Title", logo: { picture: null, alt: "" } } });
    start.mockRestore();
    fireEvent.change(view.container.querySelector<HTMLInputElement>('input[data-header-picture-input="logo"]')!, { target: { files: [new File(["x"], "logo.png", { type: "image/png" })] } });
    act(() => setDataPageAttribute(editor, { name: "header", value: { title: "Title", logo: { picture: null, alt: "New description" } } }));
    expect(view.getByLabelText("Adding picture")).toBeTruthy();
    await act(async () => { pending.resolve({ status: "stored", fileId: "logo", width: 1, height: 1 }); await storage.uploads.waitUntilIdle(); });
    expect(getDataPageAttribute(editor.state, "header").logo).toEqual({ picture: { fileId: "logo" }, alt: "New description" });
  } finally { pending.resolve({ status: "refused", reason: "wrong_type" }); upload.mockRestore(); }
});


it.each(["cover", "logo"] as const)("preserves an empty %s description through Article, history and upload", async (part) => {
  const upload = vi.spyOn(DataPagePictureClient, "upload").mockResolvedValue({ status: "stored", fileId: "fresh", width: 1, height: 1 });
  try {
    const { editor, storage, start, view } = createHeaderPicturesFixture({ header: { title: "Title", author: "Author", [part]: { picture: null, alt: "" } }, withChoices: true });
    start.mockRestore();
    const description = view.getByRole("textbox", { name: "Describe this picture" });
    fireEvent.change(description, { target: { value: "  A view  " } });
    fireEvent.blur(description);
    const before = editor.getJSON();
    fireEvent.click(view.getByRole("button", { name: /Article or blog post/ }));
    const after = editor.getJSON();
    expect(getDataPageAttribute(editor.state, "header")[part]).toEqual({ picture: null, alt: "  A view  " });
    act(() => { expect(undo(editor.state, editor.view.dispatch)).toBe(true); });
    expect(editor.getJSON()).toEqual(before);
    act(() => { expect(redo(editor.state, editor.view.dispatch)).toBe(true); });
    expect(editor.getJSON()).toEqual(after);
    fireEvent.change(view.container.querySelector<HTMLInputElement>(`input[data-header-picture-input="${part}"]`)!, { target: { files: [new File(["x"], "new.png", { type: "image/png" })] } });
    await act(async () => { await storage.uploads.waitUntilIdle(); });
    expect(getDataPageAttribute(editor.state, "header")[part]).toEqual({ picture: { fileId: "fresh" }, alt: "  A view  " });
  } finally { upload.mockRestore(); }
});

it("lets a truly empty logo follow the Article template", () => {
  const { editor, view } = createHeaderPicturesFixture({ header: { title: "Title", author: "Author", logo: { picture: null, alt: " " } }, withChoices: true });
  fireEvent.click(view.getByRole("button", { name: /Article or blog post/ }));
  expect(getDataPageAttribute(editor.state, "header").logo).toBeUndefined();
  expect(getDataPageAttribute(editor.state, "header").cover).toEqual({ picture: null, alt: "" });
});
