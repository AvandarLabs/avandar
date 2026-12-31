import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { propEq } from "@avandar/utils";
import { build } from "vite";
import { createRealTempDirectory } from "../../../tests/createRealTempDirectory";
import { linkAppDependencies } from "../../../tests/linkAppDependencies";
import {
  makeShowcaseViteConfigFromAppRoot,
  SHOWCASE_PAGES,
} from "../makeShowcaseViteConfigFromAppRoot";

const SAMPLE_IMPORT = 'import { IconTrash } from "@tabler/icons-react";';
const REPORT_FILE = "REPORT_FILE";

/**
 * A page module that imports icons in several forms, and writes which ones it
 * got to a report file when Node runs it.
 */
const PAGE_SOURCE = `
import {
  IconAlertCircle,
  IconArrowBackUp as ResetIcon,
  Icon123,
  type IconProps,
} from "@tabler/icons-react";
const props: IconProps = { size: 14 };
process.getBuiltinModule("node:fs").writeFileSync(${'"'}${REPORT_FILE}${'"'}, JSON.stringify({
  icons: [IconAlertCircle, ResetIcon, Icon123].map((icon) => icon.displayName),
  size: props.size,
  sample: ${"`"}${SAMPLE_IMPORT}${"`"},
}));
`;

/** Writes a showcase whose only script is `source`, on its index page. */
async function _writeShowcaseFixture({
  root,
  source,
}: Readonly<{ root: string; source: string }>): Promise<void> {
  await linkAppDependencies(root);
  await Promise.all(
    ["showcase", "scripts", "src/gallery"].map((directory) => {
      return fs.mkdir(path.join(root, directory), { recursive: true });
    }),
  );
  // Keeps the build from reading the Avandar theme.
  await fs.writeFile(
    path.join(root, "scripts/readTheme.ts"),
    "process.stdout.write(JSON.stringify({ primary: [], neutral: [] }));",
  );
  await fs.writeFile(
    path.join(root, "showcase/page.ts"),
    source.replace(REPORT_FILE, path.join(root, "report.json")),
  );
  await Promise.all(
    SHOWCASE_PAGES.map((page) => {
      return fs.writeFile(
        path.join(root, "showcase", `${page}.html`),
        page === "index"
          ? '<!doctype html><script type="module" src="./page.ts"></script>'
          : "<!doctype html><p>Empty</p>",
      );
    }),
  );
}

/** Builds the fixture showcase and lists the icon files Rollup read. */
async function _buildShowcase({
  root,
  source,
}: Readonly<{ root: string; source: string }>): Promise<{
  iconFiles: string[];
  pageScript: string;
}> {
  await _writeShowcaseFixture({ root, source });
  const config = makeShowcaseViteConfigFromAppRoot({
    appRoot: root,
    isWatching: false,
  });
  const iconFiles: string[] = [];
  const result = await build({
    ...config,
    logLevel: "silent",
    // The preload polyfill needs a browser, and Node runs the built page.
    build: { ...config.build, modulePreload: false },
    plugins: [
      ...(config.plugins ?? []),
      {
        name: "record-icon-files",
        moduleParsed: ({ id }) => {
          if (/@tabler\/icons-react\/.*\/icons\/Icon\w+\.mjs$/.test(id)) {
            iconFiles.push(path.basename(id));
          }
        },
      },
    ],
  });
  assert.ok("output" in result);
  const page = result.output.find(propEq("type", "chunk"));
  assert.ok(page);
  return {
    iconFiles: iconFiles.sort(),
    pageScript: path.join(root, "out/showcase/browser", page.fileName),
  };
}

test("the showcase build reads only the Tabler icon files a page imports", async () => {
  const root = await createRealTempDirectory("tabler-icons-");
  try {
    const { iconFiles } = await _buildShowcase({ root, source: PAGE_SOURCE });
    assert.deepEqual(iconFiles, [
      "IconAlertCircle.mjs",
      "IconArrowBackUp.mjs",
      "IconNumber123.mjs",
    ]);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("a built page gets the same Tabler icons it imported", async () => {
  const root = await createRealTempDirectory("tabler-icons-run-");
  try {
    const { pageScript } = await _buildShowcase({ root, source: PAGE_SOURCE });
    await import(pathToFileURL(pageScript).href);
    assert.deepEqual(
      JSON.parse(await fs.readFile(path.join(root, "report.json"), "utf8")),
      {
        icons: ["AlertCircle", "ArrowBackUp", "Number123"],
        size: 14,
        sample: SAMPLE_IMPORT,
      },
    );
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
