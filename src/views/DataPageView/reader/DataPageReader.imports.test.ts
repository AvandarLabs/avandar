/** Keeps editor runtime dependencies out of the reader's static imports. */
import { expect, it } from "vitest";
import { getStaticImports } from "../../../../tests/getStaticImports";

const EDITOR_PACKAGES = /^(@tiptap\/|prosemirror-|@puckeditor\/)/;
const EDITOR_FILES =
  /src\/views\/DataPageView\/(editor|document|widgets)\/|\/DataPageEditorSession\.ts$/;

/** Returns the chain of importers, starting from the file nearest the import. */
function _getImportPath(options: {
  files: ReadonlyMap<string, string | undefined>;
  file: string | undefined;
}): string[] {
  const { files, file } = options;
  return file === undefined
    ? []
    : [file, ..._getImportPath({ files, file: files.get(file) })];
}

it("has no static imports of editor packages or modules", () => {
  const { files, packages } = getStaticImports(
    "src/views/DataPageView/reader/DataPageReader.tsx",
  );
  const editorPackages = [...packages]
    .filter(([name]) => EDITOR_PACKAGES.test(name))
    .map(([name, file]) => [name, ..._getImportPath({ files, file })]);
  const editorFiles = [...files.keys()]
    .filter((file) => EDITOR_FILES.test(file))
    .map((file) => _getImportPath({ files, file }));

  expect([...editorPackages, ...editorFiles]).toEqual([]);
});

it("includes Tiptap core in the static imports of the rich text renderer", () => {
  const { packages } = getStaticImports(
    "src/components/RichText/RichTextView/RichTextView.tsx",
  );
  expect([...packages.keys()]).toContain("@tiptap/core");
});
