import assert from "node:assert/strict";
import test from "node:test";
import { StageTheme } from "../../../../scenes/StageTheme/StageTheme";
import { getStillLabelLayout } from "./getStillLabelLayout";

const role =
  StageTheme.getClassicStageTheme().semantic.text.stage.floatingLabel;
const ROOM = { width: 346, height: 72 };
const TOTAL = "Illustrative total: 10 kits";

test("a line that fits keeps the theme's size", () => {
  assert.deepEqual(
    getStillLabelLayout({ label: TOTAL, role, room: ROOM, isOneLine: true }),
    { lines: [TOTAL], fontSize: role.fontSize, lineHeight: 1 },
  );
});

test("a line that has to stay one shrinks where a label would wrap", () => {
  const options = {
    label: "Illustrative total: 10 water purification kit",
    role,
    room: ROOM,
  };
  const line = getStillLabelLayout({ ...options, isOneLine: true });
  assert.deepEqual(line.lines, [options.label]);
  assert.ok(line.fontSize < role.fontSize && line.fontSize >= 12);
  const label = getStillLabelLayout(options);
  assert.equal(label.fontSize, role.fontSize);
  assert.equal(label.lines.length, 2);
});

test("a line too long for the least size takes a second one instead", () => {
  const { lines, fontSize, lineHeight } = getStillLabelLayout({
    label: `${"wide words ".repeat(8)}10 kits`,
    role: { ...role, letterSpacing: 0.4 },
    room: ROOM,
    isOneLine: true,
  });
  assert.ok(lines.length > 1);
  assert.ok(lines.length * fontSize * lineHeight <= ROOM.height);
});

test("a line is never taller than its room", () => {
  const { fontSize } = getStillLabelLayout({
    label: "10",
    role: { ...role, fontSize: 96 },
    room: { width: 346, height: 40 },
    isOneLine: true,
  });
  assert.equal(fontSize, 40);
});
