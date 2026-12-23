/*
 * No dead tokens: every semantic and component token is read by a renderer,
 * or referenced by a token that is. Readers are found four ways: stock
 * shapes report reads while all 170 stock presets render, the continuity
 * plan builder reports reads through a usage proxy for all 36 compositions
 * and sample films, stage CSS modules name `--video-*` variables, and stage
 * TSX, with its comments removed, names token paths, or calls
 * `useVideoProps({ name: "Name", props: {} })` and names the prop.
 * `sketch.profile`,
 * `camera.presets`, and `motion.easingProfiles` are menus: one member in
 * use keeps the whole menu, like an atomic scale.
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  AUDITED_TOKEN_PATHS,
  LIVE_TOKEN_PATHS,
  READS,
} from "./every-token-has-a-reader.fixtures";

test("every reader source finds tokens, so a broken collector cannot pass the audit", () => {
  Object.entries(READS).forEach(([name, reads]) => {
    return assert.ok(reads.length > 0, name);
  });
});

test("every token is read by a renderer or referenced by one that is", () => {
  assert.deepEqual(
    AUDITED_TOKEN_PATHS.filter((tokenPath) => {
      return !LIVE_TOKEN_PATHS.has(tokenPath);
    }),
    [],
  );
});

test("atomic font family and weight tokens are read through the roles that reference them", () => {
  assert.ok(LIVE_TOKEN_PATHS.has("atomic.fontFamily"));
  assert.ok(LIVE_TOKEN_PATHS.has("atomic.fontWeight"));
});
