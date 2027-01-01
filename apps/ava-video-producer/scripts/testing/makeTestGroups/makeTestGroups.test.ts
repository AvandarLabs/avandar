import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { MAX_GROUP_FILES, makeTestGroups } from "./makeTestGroups";
import type { TestLane } from "../getTestLanes/getTestLanes";

const SHARED: TestLane = { id: "production", react: "production" };
const HOOKED: TestLane = { id: "production hooks", react: "production" };

function _makeFiles({
  folder,
  count,
}: Readonly<{ folder: string; count: number }>): string[] {
  return Array.from({ length: count }, (_, index) => {
    return `${folder}/__tests__/${index}.test.ts`;
  });
}

test("files share a process only with files of their lane", () => {
  const lanes = new Map<string, TestLane>([
    ["a.test.ts", SHARED],
    ["b.test.ts", HOOKED],
    ["c.test.ts", { id: "c.test.ts", react: "development" }],
    ["d.test.ts", SHARED],
    ["e.test.ts", HOOKED],
  ]);
  assert.deepEqual(makeTestGroups({ files: [...lanes.keys()], lanes }), [
    { files: ["a.test.ts", "d.test.ts"], react: "production" },
    { files: ["b.test.ts", "e.test.ts"], react: "production" },
    { files: ["c.test.ts"], react: "development" },
  ]);
});

test("the tests of one subject stay together, and every file runs once", () => {
  const files = [
    ..._makeFiles({ folder: "src/One", count: 7 }),
    ..._makeFiles({ folder: "src/Two", count: 7 }),
    ..._makeFiles({ folder: "src/Three", count: 5 }),
    ..._makeFiles({ folder: "src/Large", count: MAX_GROUP_FILES + 1 }),
  ];
  const lanes = new Map(
    files.map((file) => {
      return [file, SHARED] as const;
    }),
  );
  const groups = makeTestGroups({ files, lanes }).map(prop("files"));
  assert.deepEqual(groups.flat(), files);
  const sizes = groups.map((group) => {
    return group.length;
  });
  assert.deepEqual(sizes, [7, 7 + 5, MAX_GROUP_FILES, 1]);
});
