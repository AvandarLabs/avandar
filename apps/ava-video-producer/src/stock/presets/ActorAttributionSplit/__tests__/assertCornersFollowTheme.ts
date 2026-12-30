import assert from "node:assert/strict";
import {
  makeClassicTheme,
  makePresetStage,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";

/** The radius of the first rectangle after a mark. */
function _getCorner({
  markup,
  mark,
}: Readonly<{ markup: string; mark: string }>): string {
  const part = markup.slice(markup.indexOf(mark));
  const [, radius = "0"] = /<rect[^>]* rx="([^"]*)"/.exec(part) ?? [];
  return radius;
}

/** Checks that the first card after each mark is square on a square theme. */
export function assertCornersFollowTheme<Input>({
  input,
  frame,
  marks,
  ...parts
}: Readonly<
  Omit<Parameters<typeof makePresetStage<Input>>[0], "themes"> & {
    input: Input;
    frame: number;
    marks: readonly string[];
  }
>): void {
  const semantic = { corner: { scale: 0 } };
  const square = makeClassicTheme({ name: "square", semantic });
  const stage = makePresetStage<Input>({ ...parts, themes: [square] });
  marks.forEach((mark) => {
    const [round, flat] = [undefined, "square"].map((themeName) => {
      const markup = stage.draw({ frame, input, themeName });
      assert.ok(markup.includes(mark), mark);
      return _getCorner({ markup, mark });
    });
    assert.notEqual(round, "0", mark);
    assert.equal(flat, "0", mark);
  });
}
