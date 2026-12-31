// @vitest-environment happy-dom
/** Exercises picture controls against the page editor and its history. */
import { I18nProvider } from '@lingui/react';
import { MantineProvider } from '@mantine/core';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Editor } from '@tiptap/core';
import { redo, undo } from '@tiptap/pm/history';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import { EditorContent } from '@tiptap/react';
import { afterEach, expect, it, vi } from 'vitest';
import { i18n } from '@/i18n/i18n';
import { createDataPageNodes } from '@/views/DataPageView/document/createDataPageNodes';
import { DataPageUpkeep } from '@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep';
import { BlockGuards } from '@/views/DataPageView/editor/BlockGuards/BlockGuards';
import { createDataPageNodeViews } from '@/views/DataPageView/editor/nodeViews/createDataPageNodeViews';
import { AddLine } from '@/views/DataPageView/editor/SlashMenu/AddLine/AddLine';
import { createSlashMenuExtension } from '@/views/DataPageView/editor/SlashMenu/createSlashMenuExtension';
import { DataPageEditorSessionContext } from '@/views/DataPageView/page/DataPageEditorSession';
import { PictureFilesExtension } from '@/views/DataPageView/pictures/PictureFilesExtension/PictureFilesExtension';
import { PictureKeys } from '@/views/DataPageView/pictures/PictureKeys/PictureKeys';

function open(content: object[], session?: { isReadOnly: boolean; saving: { getSnapshot: () => { status: string } } }) {
  const editor = new Editor({ extensions: [...createDataPageNodes(createDataPageNodeViews({} as never)), PictureFilesExtension, PictureKeys, BlockGuards, DataPageUpkeep, createSlashMenuExtension()], content: { type: 'doc', content } });
  editor.storage.pictureFiles.dataPageId = 'page';
  const start = vi.spyOn(editor.storage.pictureFiles.uploads, 'start');
  start.mockImplementation(() => {});
  const rendered = render(<QueryClientProvider client={new QueryClient()}><MantineProvider><I18nProvider i18n={i18n}><DataPageEditorSessionContext.Provider value={session as never}><EditorContent editor={editor}/></DataPageEditorSessionContext.Provider></I18nProvider></MantineProvider></QueryClientProvider>);
  return { editor, start, ...rendered };
}
const paragraph = { type: 'paragraph', attrs: { id: 'text' }, content: [{ type: 'text', text: 'Hello' }] };
const image = (picture: object | null) => ({ type: 'image', attrs: { id: 'image', picture, alt: '' } });
function upload(container: HTMLElement, start: ReturnType<typeof vi.fn>) {
  fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [new File(['x'], 'x.png', { type: 'image/png' })] } });
  act(() => { start.mock.calls.at(-1)![0].onStored({ fileId: 'new.png', width: 100, height: 100 }); });
}
function goUndo(editor: Editor) { act(() => { undo(editor.state, editor.view.dispatch); }); }
afterEach(() => { document.body.replaceChildren(); });

it('undoes a file applied to an existing empty picture without removing the block', async () => {
  const { editor, container, start } = open([image(null), paragraph]);
  await waitFor(() => expect(container.querySelector('input[type=file]')).toBeTruthy());
  upload(container, start);
  goUndo(editor);
  expect(editor.state.doc.firstChild?.type.name).toBe('image');
  expect(editor.state.doc.firstChild?.attrs.picture).toBeNull();
  act(() => { editor.destroy(); });
});

it('undoes a menu-added picture and its first file together, and restores both on redo', async () => {
  const { editor, container, start } = open([paragraph]);
  const before = editor.getJSON();
  act(() => { AddLine.open(editor.view, 0); });
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  act(() => { editor.view.dispatch(editor.state.tr.insertText('picture')); });
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  await waitFor(() => expect(screen.getByRole('option', { name: /picture/i })).toBeTruthy());
  fireEvent.click(screen.getByRole('option', { name: /picture/i }));
  await waitFor(() => expect(container.querySelector('input[type=file]')).toBeTruthy());
  upload(container, start);
  goUndo(editor);
  expect(editor.getJSON()).toEqual(before);
  act(() => { redo(editor.state, editor.view.dispatch); });
  expect(editor.state.doc.lastChild?.attrs.picture).toEqual({ fileId: 'new.png' });
  act(() => { editor.destroy(); });
});

it('starts a line below a selected picture on Enter', async () => {
  const { editor } = open([image(null)]);
  act(() => { editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 0))); });
  act(() => { editor.view.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); });
  expect(editor.state.doc.childCount).toBe(2);
  expect(editor.state.doc.lastChild?.type.name).toBe('paragraph');
  act(() => { editor.destroy(); });
});

it('undoes removing a picture through its menu', async () => {
  const { editor } = open([image({ fileId: 'old.png' }), paragraph]);
  fireEvent.click(await screen.findByRole('button', { name: /change this picture/i }));
  fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));
  expect(editor.state.doc.firstChild?.type.name).toBe('paragraph');
  goUndo(editor);
  expect(editor.state.doc.firstChild?.attrs.picture).toEqual({ fileId: 'old.png' });
  act(() => { editor.destroy(); });
});

it('undoes replacing a picture through its menu', async () => {
  const { editor, container, start } = open([image({ fileId: 'old.png' }), paragraph]);
  fireEvent.click(await screen.findByRole('button', { name: /change this picture/i }));
  fireEvent.click(await screen.findByRole('button', { name: /choose another picture/i }));
  upload(container, start);
  goUndo(editor);
  expect(editor.state.doc.firstChild?.attrs.picture).toEqual({ fileId: 'old.png' });
  act(() => { editor.destroy(); });
});

it('closes the menu on Escape before Escape selects the picture from a control', async () => {
  const { editor, container } = open([image({ fileId: 'old.png' }), paragraph]);
  fireEvent.click(await screen.findByRole('button', { name: /change this picture/i }));
  const description = await screen.findByRole('textbox', { name: /describe it for people/i });
  act(() => { editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 2))); });
  fireEvent.keyDown(description, { key: 'Escape' });
  expect(editor.state.selection).toBeInstanceOf(TextSelection);
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull());
  const control = container.querySelector('input[aria-label="Describe this picture"]')!;
  fireEvent.keyDown(control, { key: 'Escape' });
  expect(editor.state.selection).toBeInstanceOf(NodeSelection);
  expect(editor.state.selection.from).toBe(0);
  act(() => { editor.destroy(); });
});

it.each(['stale', 'refused'] as const)('ignores a completed file when the saver is already %s', async (stopped) => {
  let status = 'saved';
  const session = { isReadOnly: false, saving: { getSnapshot: () => ({ status }) } };
  const { editor, container, start } = open([image(null), paragraph], session);
  await waitFor(() => expect(container.querySelector('input[type=file]')).toBeTruthy());
  status = stopped;
  upload(container, start);
  expect(editor.state.doc.firstChild?.attrs.picture).toBeNull();
  act(() => { editor.destroy(); });
});

it('announces a picture after it is added', async () => {
  const { editor, container, start } = open([image(null), paragraph]);
  await waitFor(() => expect(container.querySelector('input[type=file]')).toBeTruthy());
  upload(container, start);
  expect(screen.getByRole('status').textContent).toBe('Picture added');
  act(() => { editor.destroy(); });
});
