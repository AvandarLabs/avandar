import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { request as sendRequest } from "node:http";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { getLocalAssetPathsFromHtml } from "../../../tests/getLocalAssetPathsFromHtml";
import {
  LICENSE_FIXTURE,
  LicenseFixtures,
} from "../../../tests/LicenseFixtures";
import { SPAWN_TIME_LIMITS } from "../../../tests/spawnTimeLimits.constants";
import { SHOWCASE_PUBLIC_FILES } from "../showcaseVitePluginHelpers";
import { ShowcasePortFixture } from "./ShowcasePortFixture/ShowcasePortFixture";
import { spawnShowcaseServer } from "./spawnShowcaseServer";
import type { ChildProcess } from "node:child_process";

const APP_ROOT = fileURLToPath(new URL("../../../", import.meta.url));

/** Reads every built showcase page and bundle, and the product bundle. */
async function _readBuiltShowcaseFiles(): Promise<string[]> {
  const site = path.join(APP_ROOT, "out/showcase/browser");
  const builtFiles = (await readdir(site, { recursive: true }))
    .map((filename) => {
      return path.join(site, filename);
    })
    .filter((filename) => {
      return /\.(?:html|js|css)$/.test(filename);
    });
  assert.ok(
    builtFiles.some((filename) => {
      return filename.endsWith(".js");
    }),
    "The showcase build emitted no scripts",
  );
  return Promise.all(
    [...builtFiles, path.join(APP_ROOT, "out/showcase/product/product.js")].map(
      (filename) => {
        return readFile(filename, "utf8");
      },
    ),
  );
}

/** What a build that went wrong, or a crashed server, writes. */
const BUILD_PROBLEMS = /\[WARNING\]|\[ERROR\]|Cannot rebuild|at Server\./;

/** What the build writes once it has compiled the product. */
const BUILD_REPORT = /Built Avandar components/;

function _assertNoLicenseLeak(text: string): void {
  assert.ok(!text.includes(LICENSE_FIXTURE.privateKey), "Private key leaked");
  assert.ok(
    !text.includes(LICENSE_FIXTURE.unrelatedSecret),
    "Unrelated dotenv secret leaked",
  );
}

test("an occupied showcase port exits with actionable guidance before it builds", async () => {
  const { directory, occupied, child } =
    await ShowcasePortFixture.startWithOccupiedPort();
  let output = "";
  child.stdout.on("data", (chunk) => {
    output += chunk;
  });
  child.stderr.on("data", (chunk) => {
    output += chunk;
  });
  const timeout = setTimeout(() => {
    return child.kill("SIGKILL");
  }, SPAWN_TIME_LIMITS.spawnedScriptMs);
  try {
    const [code, signal] = await once(child, "close");
    assert.equal(signal, null, output);
    assert.equal(code, 1, output);
    assert.match(output, /PORT=\d+ pnpm showcase/);
    assert.doesNotMatch(output, BUILD_PROBLEMS);
    assert.doesNotMatch(output, BUILD_REPORT);
    _assertNoLicenseLeak(output);
  } finally {
    clearTimeout(timeout);
    child.kill("SIGKILL");
    await new Promise<void>((resolve) => {
      return occupied.close(() => {
        return resolve();
      });
    });
    await rm(directory, { recursive: true, force: true });
  }
});

/** Every showcase page, by the path a browser requests. */
const PAGE_PATHS = [
  "/",
  "/index.html",
  "/productions.html",
  "/compositions.html",
  "/live.html",
  "/motion.html",
] as const;

/**
 * Paths outside the bounded showcase routes. Each must be refused without
 * reading the repository, private `.videos/` projects, or app source.
 */
const REFUSED_PATHS = [
  "/package.json",
  "/AGENTS.md",
  "/.env.local",
  "/.videos/project/storyboard.json",
  "/%2e%2e/package.json",
  "/%2e%2e/%2e%2e/package.json",
  "/assets/%2e%2e/%2e%2e/package.json",
  "/src/showcase/LivePlayer.tsx",
  "/showcase/index.html",
  "/node_modules/react/package.json",
  "/scripts/showcase/server/server.ts",
  "/out/showcase/exports/",
  "/not-a-page.html",
  "/fonts/unregistered.woff2",
  "/fonts/figtreeStudio/900.woff2",
  "/fonts/README.md",
  "/fonts/OFL-Figtree.txt",
] as const;

type ShowcaseRequest = {
  port: number;
  pathname: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
};

/** Sends one raw request, leaving the path exactly as written. */
function _request(options: Readonly<ShowcaseRequest>): Promise<{
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}> {
  const { port, pathname, method = "GET", headers, body } = options;
  return new Promise((resolve, reject) => {
    const outgoing = sendRequest(
      {
        host: "127.0.0.1",
        port,
        path: pathname,
        method,
        headers: { host: `localhost:${port}`, ...headers },
      },
      (response) => {
        let responseBody = "";
        response.setEncoding("utf8");
        response.on("data", (chunk: string) => {
          responseBody += chunk;
        });
        response.on("end", () => {
          resolve({
            status: response.statusCode ?? 0,
            headers: response.headers,
            body: responseBody,
          });
        });
      },
    );
    outgoing.on("error", reject);
    outgoing.end(body);
  });
}

async function _findFreePort(): Promise<number> {
  const probe = createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const address = probe.address();
  assert.ok(address && typeof address !== "string");
  await new Promise<void>((resolve) => {
    return probe.close(() => {
      return resolve();
    });
  });
  return address.port;
}

/**
 * Starts `pnpm showcase`'s server and resolves once it listens, with a reader
 * for everything it has written so far.
 */
async function _startShowcase(
  options: Readonly<{ port: number; keyFile: string }>,
): Promise<{ child: ChildProcess; getOutput: () => string }> {
  const child = spawnShowcaseServer(options);
  let output = "";
  // The server builds the product and every page before it listens.
  const timeout = setTimeout(() => {
    return child.kill("SIGKILL");
  }, SPAWN_TIME_LIMITS.showcaseBuildMs);
  await new Promise<void>((resolve, reject) => {
    const onData = (chunk: Buffer) => {
      output += chunk;
      if (output.includes("Live showcase:")) {
        resolve();
      }
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.once("close", (code) => {
      reject(new Error(`Showcase exited with ${code}:\n${output}`));
    });
  }).finally(() => {
    clearTimeout(timeout);
  });
  return {
    child,
    getOutput: () => {
      return output;
    },
  };
}

async function _verifyPages(port: number): Promise<void> {
  // Every request is an independent GET, so the pages load in parallel.
  await Promise.all(
    PAGE_PATHS.map(async (pathname) => {
      const page = await _request({ port, pathname });
      assert.equal(page.status, 200, pathname);
      assert.match(
        String(page.headers["content-type"]),
        /^text\/html/,
        pathname,
      );
      await Promise.all(
        getLocalAssetPathsFromHtml(page.body).map(async (asset) => {
          const response = await _request({ port, pathname: asset });
          assert.equal(response.status, 200, `${pathname} loads ${asset}`);
          assert.ok(response.body.length > 0, `${asset} is empty`);
        }),
      );
    }),
  );
}

async function _verifyStaticRoutes(port: number): Promise<void> {
  const registeredPublicRoutes = Object.keys(SHOWCASE_PUBLIC_FILES);
  assert.ok(
    registeredPublicRoutes.includes("/fonts/figtreeStudio/400.woff2"),
    "curated font route registered",
  );
  await Promise.all(
    [
      ...registeredPublicRoutes,
      "/assets/title-study-poster.jpg",
      "/assets/avandar-home-poster.jpg?v=83129cdbb0e7",
    ].map(async (pathname) => {
      const response = await _request({ port, pathname });
      assert.equal(response.status, 200, pathname);
      assert.ok(response.body.length > 0, `${pathname} is non-empty`);
    }),
  );
  await Promise.all(
    REFUSED_PATHS.map(async (pathname) => {
      const response = await _request({ port, pathname });
      assert.equal(response.status, 404, pathname);
    }),
  );
  const foreignHost = await _request({
    port,
    pathname: "/",
    headers: { host: "example.com" },
  });
  assert.equal(foreignHost.status, 403);
  const post = await _request({
    port,
    pathname: "/index.html",
    method: "POST",
  });
  assert.equal(post.status, 405);
}

async function _verifyEvents(port: number): Promise<void> {
  const response = await new Promise<string>((resolve, reject) => {
    const outgoing = sendRequest(
      {
        host: "127.0.0.1",
        port,
        path: "/events",
        headers: { host: `localhost:${port}` },
      },
      (incoming) => {
        assert.equal(incoming.statusCode, 200);
        assert.match(
          String(incoming.headers["content-type"]),
          /text\/event-stream/,
        );
        incoming.setEncoding("utf8");
        incoming.once("data", (chunk: string) => {
          outgoing.destroy();
          resolve(chunk);
        });
      },
    );
    outgoing.on("error", reject);
    outgoing.end();
  });
  assert.match(response, /^data: [0-9a-f-]{36}:\d+\n\n$/);
}

/** POSTs a body to the export route from the local origin by default. */
function _post({
  port,
  body,
  headers = { origin: `http://localhost:${port}` },
}: Readonly<{
  port: number;
  body: string;
  headers?: Record<string, string>;
}>) {
  return _request({
    port,
    pathname: "/api/exports",
    method: "POST",
    headers,
    body,
  });
}

async function _verifyExportValidation(port: number): Promise<void> {
  const cases: ReadonlyArray<[string, number, Record<string, string>?]> = [
    ['{"id":"title-study"}', 403, {}],
    ["{not json", 400],
    ['{"id":"title-study","extra":true}', 400],
    ['{"id":"not-a-film"}', 400],
    [`{"id":"${"x".repeat(300000)}"}`, 413],
  ];
  await cases.reduce(async (previous, [body, status, headers]) => {
    await previous;
    const request = headers ? { port, body, headers } : { port, body };
    assert.equal((await _post(request)).status, status);
  }, Promise.resolve());
  const captions = await _request({
    port,
    pathname: "/api/captions",
    method: "POST",
    body: '{"id":"title-study"}',
  });
  assert.equal(captions.status, 403);
  const unknownJob = "/api/exports/00000000-0000-0000-0000-000000000000";
  assert.equal((await _request({ port, pathname: unknownJob })).status, 404);
  assert.equal(
    (await _request({ port, pathname: `${unknownJob}/download` })).status,
    404,
  );
  assert.equal(
    (await _request({ port, pathname: "/api/unknown", method: "PUT" })).status,
    405,
  );
  const film = await _request({ port, pathname: "/api/films/title-study" });
  assert.equal(film.status, 200);
  assert.equal(JSON.parse(film.body).id, "title-study");
  assert.equal(
    (await _request({ port, pathname: "/api/films/not-a-film" })).status,
    404,
  );
}

test("showcase serves its pages, players, and API through bounded local routes without exposing a license key", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "showcase-routes-"));
  const keyFile = path.join(directory, ".env.local");
  await writeFile(keyFile, LicenseFixtures.makeFixtureFromDirectory());
  const port = await _findFreePort();
  let child: ChildProcess | undefined;
  try {
    const showcase = await _startShowcase({ port, keyFile });
    child = showcase.child;
    assert.match(showcase.getOutput(), BUILD_REPORT);
    assert.doesNotMatch(showcase.getOutput(), BUILD_PROBLEMS);
    await _verifyPages(port);
    await _verifyStaticRoutes(port);
    await _verifyEvents(port);
    await _verifyExportValidation(port);
    const bundles = await _readBuiltShowcaseFiles();
    [...bundles, showcase.getOutput()].forEach(_assertNoLicenseLeak);
  } finally {
    if (child && child.exitCode === null) {
      const exited = once(child, "exit");
      child.kill("SIGTERM");
      await exited;
    }
    await rm(directory, { recursive: true, force: true });
  }
});
