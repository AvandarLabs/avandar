/*
 * A region or an outline is placed by the picture's width over its height. A
 * file of another shape would be stretched or outlined beside the point.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { storyboardSchema } from "../../../storyboard/schema/schema";
import type { WindowSource } from "../../scenes.types";

const APP = new URL("../../../../", import.meta.url);

/** Reads a PNG's own width over its height from its header. */
function _readAspectRatio(src: string): number {
  const header = fs.readFileSync(new URL(`public/${src}`, APP)).subarray(0, 24);
  assert.equal(header.toString("latin1", 1, 4), "PNG", src);
  return header.readUInt32BE(16) / header.readUInt32BE(20);
}

/** Every still of a tracked film that shows a region or outlines a part. */
function _readPlacedSources(): WindowSource[] {
  const folder = new URL("storyboards/", APP);
  return fs
    .readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((file) => {
      return file.endsWith(".json");
    })
    .flatMap((file) => {
      const text = fs.readFileSync(new URL(file, folder), "utf8");
      return storyboardSchema.parse(JSON.parse(text)).shots;
    })
    .flatMap((shot): WindowSource[] => {
      return shot.scene === "tilted-window"
        ? [
            ...(shot.props.windows ?? []),
            ...(shot.props.secondary ? [shot.props.secondary] : []),
            ...(shot.props.pair ?? []).map(({ window }) => {
              return window;
            }),
          ]
        : [];
    })
    .filter((source) => {
      return source.kind === "image" && (source.region || source.highlight);
    });
}

test("every still that is placed by fractions has the shape its plan states", () => {
  const sources = _readPlacedSources();
  assert.ok(sources.length >= 2);
  sources.forEach(({ src, aspectRatio = 1.6 }) => {
    assert.ok(Math.abs(_readAspectRatio(src) - aspectRatio) < 0.002, src);
  });
});
