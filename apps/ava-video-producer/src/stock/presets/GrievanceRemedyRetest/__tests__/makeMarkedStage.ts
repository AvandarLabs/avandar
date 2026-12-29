import {
  makeCardStage,
  type CardStage,
} from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  getUnion,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

/** One frame of an input, Classic and the default input unless named. */
export type Shot<Input> = {
  frame: number;
  input?: Input;
  themeName?: string;
};

type Mark = { name: string; value?: string };

/** A card stage whose tests ask where the parts of a picture are. */
export type MarkedStage<Input> = CardStage<Input> & {
  /** Draws one frame, or returns it if it has been drawn before. */
  drawShot: (shot: Readonly<Shot<Input>>) => string;
  /** The ink that carries a `data-*` name, or a value of it. */
  getMarkedInk: (options: Readonly<Shot<Input> & Mark>) => Ink[];
  /** The box around that ink, or undefined when nothing is painted. */
  getMarkedBox: (options: Readonly<Shot<Input> & Mark>) => Box | undefined;
  /** The `data-*` numbers of the first element that carries a name. */
  getMarkedPoint: (
    options: Readonly<Shot<Input> & Mark & Readonly<{ x: string; y: string }>>,
  ) => { x: number; y: number } | undefined;
};

/** Keeps what a function has made for each key. */
function _makeCache<Value>(): (
  options: Readonly<{ key: string; make: () => Value }>,
) => Value {
  const values = new Map<string, Value>();
  return ({ key, make }) => {
    const value = values.get(key) ?? make();
    values.set(key, value);
    return value;
  };
}

function _isMarked({
  part: { data },
  name,
  value,
}: Readonly<Mark & Readonly<{ part: Ink }>>): boolean {
  return value === undefined ? data[name] !== undefined : data[name] === value;
}

/** Two numbers of the first element of a drawing that carries a mark. */
function _getPointFromMarkup({
  markup,
  name,
  value,
  x,
  y,
}: Readonly<Mark & Readonly<{ markup: string; x: string; y: string }>>) {
  const mark = value === undefined ? `${name}="` : `${name}="${value}"`;
  const tag = markup.split("<").find((candidate) => {
    return candidate.includes(` ${mark}`);
  });
  const [left, top] = [x, y].map((axis) => {
    return Number(tag?.match(new RegExp(` ${axis}="([^"]*)"`))?.[1]);
  });
  return tag === undefined ? undefined : { x: left, y: top };
}

/** Finds the ink of a mark, and reads each drawing only once. */
function _makeInkFinder<Input>(
  drawShot: MarkedStage<Input>["drawShot"],
): MarkedStage<Input>["getMarkedInk"] {
  const inks = _makeCache<Ink[]>();
  return ({ name, value, ...shot }) => {
    const markup = drawShot(shot);
    const ink = inks({
      key: markup,
      make: () => {
        return getPaintedInkFromMarkup(markup);
      },
    });
    return ink.filter((part) => {
      return _isMarked({ part, name, value });
    });
  };
}

/**
 * A stage that finds the parts of a preset by their marks. It keeps what it
 * has drawn, since tests ask for many parts of the same frame.
 */
export function makeMarkedStage<Input>({
  defaultInput,
  ...parts
}: Readonly<
  Parameters<typeof makeCardStage<Input>>[0] & { defaultInput: Input }
>): MarkedStage<Input> {
  const stage = makeCardStage<Input>(parts);
  const drawings = _makeCache<string>();
  const drawShot: MarkedStage<Input>["drawShot"] = (shot) => {
    const drawing = { input: defaultInput, themeName: "classic", ...shot };
    return drawings({
      key: JSON.stringify([shot.frame, drawing.themeName, drawing.input]),
      make: () => {
        return stage.draw(drawing);
      },
    });
  };
  const getMarkedInk = _makeInkFinder(drawShot);
  return {
    ...stage,
    drawShot,
    getMarkedInk,
    getMarkedBox: (options) => {
      return getUnion(getMarkedInk(options));
    },
    getMarkedPoint: (options) => {
      return _getPointFromMarkup({ ...options, markup: drawShot(options) });
    },
  };
}
