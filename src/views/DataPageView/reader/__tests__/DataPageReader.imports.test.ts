/** Keeps editor runtime dependencies out of the reader's static imports. */
import { resolve, sep } from "node:path";
import { expect, it } from "vitest";
import { getStaticImports } from "../../../../../tests/getStaticImports";

const EDITOR_PACKAGES =
  /^(?:@tiptap\/|prosemirror-|@puckeditor\/|@mantine\/tiptap(?:\/|$))/;
const EDITOR_FILES =
  /src\/views\/DataPageView\/(editor|document|widgets)\/|\/DataPageEditorSession\.ts$/;

// Transpiling both dependency graphs can exceed the default under load.
const GRAPH_TIMEOUT_MS = 20_000;

/**
 * Returns the chain of importers, starting from the file nearest the import.
 */
function _getImportPath(options: {
  files: ReadonlyMap<string, string | undefined>;
  file: string | undefined;
}): string[] {
  const { files, file } = options;
  return file === undefined
    ? []
    : [file, ..._getImportPath({ files, file: files.get(file) })];
}

it(
  "has no static imports of editor packages or modules",
  () => {
    const { files, packages } = getStaticImports(
      "src/views/DataPageView/reader/DataPageReader/DataPageReader.tsx",
    );
    const editorPackages = [...packages]
      .filter(([name]) => {
        return EDITOR_PACKAGES.test(name);
      })
      .map(([name, file]) => {
        return [name, ..._getImportPath({ files, file })];
      });
    const editorFiles = [...files.keys()]
      .filter((file) => {
        return EDITOR_FILES.test(file.split(sep).join("/"));
      })
      .map((file) => {
        return _getImportPath({ files, file });
      });

    expect([...editorPackages, ...editorFiles]).toEqual([]);
  },
  GRAPH_TIMEOUT_MS,
);

it(
  "includes Tiptap core in the static imports of the rich text renderer",
  () => {
    const { packages } = getStaticImports(
      "src/components/RichText/RichTextView/RichTextView.tsx",
    );
    expect([...packages.keys()]).toContain("@tiptap/core");
  },
  GRAPH_TIMEOUT_MS,
);

it("follows the data page schema's workspace package import into its source", () => {
  const root = resolve(import.meta.dirname, "../../../../..");
  const schema =
    "shared/models/DataPage/DataPageDocument/DataPageBlockSchema.ts";
  const { files } = getStaticImports(schema);
  const utils = resolve(root, "packages/shared/utils/src/index.ts");
  const prop = resolve(
    root,
    "packages/shared/utils/src/objects/hofs/prop/prop.ts",
  );

  expect(files.get(utils)).toBe(resolve(root, schema));
  expect(files.get(prop)).toBe(utils);
});
