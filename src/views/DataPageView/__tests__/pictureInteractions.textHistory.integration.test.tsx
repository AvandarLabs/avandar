/** Checks that a run of typing in a picture menu is one editor undo step. */
import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { getDataPageAttribute } from "@/views/DataPageView/editor/dataPageAttributes";
import {
  cleanupHeaderPicturesFixtures,
  createHeaderPicturesFixture,
} from "@/views/DataPageView/page/PageHeader/HeaderPictures.fixtures";
import {
  choosePictureReplacement,
  completePictureUpload,
  image,
  openPictureInteractions,
  paragraph,
} from "./pictureInteractions.fixtures";
import type { Editor } from "@tiptap/core";

const OLD = { fileId: "old.png" };
const REPLACEMENT = { fileId: "replacement.png" };
const DESCRIPTION_LABEL = "Describe it for people who cannot see it";
const TYPED_TEXT = "a".repeat(130);

afterEach(cleanupHeaderPicturesFixtures);

async function _typeInPictureMenu(label: string): Promise<void> {
  fireEvent.click(
    await screen.findByRole("button", { name: "Change this picture" }),
  );
  const field = await screen.findByLabelText(label);
  Array.from(TYPED_TEXT).forEach((_character, index) => {
    fireEvent.change(field, {
      target: { value: TYPED_TEXT.slice(0, index + 1) },
    });
  });
  expect(field).toHaveValue(TYPED_TEXT);
}

function _undo(editor: Editor): void {
  act(() => {
    expect(editor.commands.undo()).toBe(true);
  });
}

it.each([
  ["alt", DESCRIPTION_LABEL],
  ["caption", "Text under the picture"],
] as const)(
  "undoes the body picture's %s before undoing its replacement",
  async (field, label) => {
    const { editor, start, container } = openPictureInteractions({
      content: [image(OLD), paragraph],
    });
    try {
      await choosePictureReplacement(container);
      completePictureUpload({ start, fileId: REPLACEMENT.fileId });
      await _typeInPictureMenu(label);
      expect(editor.state.doc.firstChild?.attrs[field]).toBe(TYPED_TEXT);

      _undo(editor);
      expect(editor.state.doc.firstChild?.attrs[field] ?? "").toBe("");
      expect(editor.state.doc.firstChild?.attrs.picture).toEqual(REPLACEMENT);
      _undo(editor);
      expect(editor.state.doc.firstChild?.attrs.picture).toEqual(OLD);
    } finally {
      act(() => {
        editor.destroy();
      });
    }
  },
);

it.each(["cover", "logo"] as const)(
  "undoes the %s description before undoing its replacement",
  async (part) => {
    const { editor, start, view } = createHeaderPicturesFixture({
      header: { title: "Field report", [part]: { picture: OLD, alt: "" } },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Change this picture" }),
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Choose another picture" }),
    );
    fireEvent.change(
      view.container.querySelector(
        `input[data-header-picture-input="${part}"]`,
      )!,
      { target: { files: [new File(["image"], "replacement.png")] } },
    );
    completePictureUpload({ start, fileId: REPLACEMENT.fileId });
    await _typeInPictureMenu(DESCRIPTION_LABEL);

    const readPicture = () => {
      return getDataPageAttribute(editor.state, "header")[part];
    };
    expect(readPicture()?.alt).toBe(TYPED_TEXT);
    _undo(editor);
    expect(readPicture()).toEqual({ picture: REPLACEMENT, alt: "" });
    _undo(editor);
    expect(readPicture()).toEqual({ picture: OLD, alt: "" });
  },
);
