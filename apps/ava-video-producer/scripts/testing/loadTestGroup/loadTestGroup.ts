import assert from "node:assert/strict";
import { after, before } from "node:test";

/**
 * Names that libraries and the test hooks keep on `globalThis` for
 * themselves. They set them once, as they load.
 */
const LIBRARY_GLOBAL = /^(?:__|remotion_imported$)/;

function _nameEntries({
  owner,
  values,
}: Readonly<{ owner: string; values: object }>): Array<[string, unknown]> {
  return Object.entries(values).map(([name, value]) => {
    return [`${owner}.${name}`, value];
  });
}

/** Everything of a process that test files share, by a name to report. */
function _readProcess(): Map<string, unknown> {
  const globals = Object.entries(Object.getOwnPropertyDescriptors(globalThis));
  return new Map<string, unknown>([
    ...globals.flatMap(([name, { value }]): Array<[string, unknown]> => {
      return LIBRARY_GLOBAL.test(name) ? [] : [[`globalThis.${name}`, value]];
    }),
    ..._nameEntries({ owner: "process.env", values: process.env }),
    ..._nameEntries({ owner: "console", values: console }),
    ["process.cwd()", process.cwd()],
    ["process.exitCode", process.exitCode],
  ]);
}

/** Names only: a value of the environment may be a secret. */
function _listChanges({
  expected,
  actual,
}: Readonly<{
  expected: ReadonlyMap<string, unknown>;
  actual: ReadonlyMap<string, unknown>;
}>): string[] {
  return [...new Set([...expected.keys(), ...actual.keys()])].filter((name) => {
    // Node replaces a getter by its value when it is first read.
    const isFirstRead =
      expected.has(name) &&
      expected.get(name) === undefined &&
      name.startsWith("globalThis.");
    return (
      !(isFirstRead && actual.has(name)) &&
      (expected.has(name) !== actual.has(name) ||
        !Object.is(expected.get(name), actual.get(name)))
    );
  });
}

/**
 * Loads test files into this process, one after the other, and lets their
 * tests run when all of them are loaded. Tests could otherwise start while
 * the next file still loads, and a page one of them mounts would be there
 * when that file asks for it.
 *
 * The process fails when a file does not load, and when a file changes
 * something that the files after it would see and does not put it back.
 */
export async function loadTestGroup({
  files,
  react,
}: Readonly<{
  /** The URL of each file. */
  files: readonly string[];
  react: "development" | "production";
}>): Promise<void> {
  if (react === "production") {
    process.env.NODE_ENV = "production";
  }
  const expected = _readProcess();
  const loading = Promise.withResolvers<void>();
  before(() => {
    return loading.promise;
  });
  after(() => {
    assert.deepEqual(
      _listChanges({ expected, actual: _readProcess() }),
      [],
      `One of these files changes the process they share:\n${files.join("\n")}`,
    );
  });
  try {
    for (const file of files) {
      // A file may only see what the files before it have loaded.
      // react-doctor-disable-next-line async-await-in-loop
      await import(file);
    }
    loading.resolve();
  } catch (error) {
    loading.reject(error);
    throw error;
  }
}
