import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import type { Box } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { propGt } from "@avandar/utils";

/** One painted text, the box around its letters, and how strong it is. */
export type Word = Box & {
  label: string;
  fontSize: number;
  opacity: number;
  /** The `data-*` names and values around it, the nearest one winning. */
  data: Record<string, string>;
};

type State = Pick<Word, "opacity" | "data">;

function _getAttribute({
  attributes,
  name,
}: Readonly<{ attributes: string; name: string }>): number {
  return Number(new RegExp(`\\s${name}="([^"]*)"`).exec(attributes)?.[1] ?? 1);
}

/** The opacity and the data around each text, in drawing order. */
function _getTextStates(markup: string): State[] {
  const tags = [...markup.matchAll(/<(\/?)([\w:]+)([^>]*?)(\/?)>/g)];
  return tags.reduce<{ stack: State[]; found: State[] }>(
    ({ stack, found }, [, closing, name, attributes, selfClosing]) => {
      if (closing) {
        return { stack: stack.slice(0, -1), found };
      }
      const parent = stack[stack.length - 1];
      const own = [...attributes.matchAll(/\s(data-[\w-]+)="([^"]*)"/g)].map(
        ([, field, value]) => {
          return [field, value];
        },
      );
      const state = {
        opacity:
          parent.opacity * _getAttribute({ attributes, name: "opacity" }),
        data: { ...parent.data, ...Object.fromEntries(own) },
      };
      const fill = _getAttribute({ attributes, name: "fill-opacity" });
      return {
        stack: selfClosing ? stack : [...stack, state],
        found:
          // The paint reader leaves out a text without a single letter.
          name === "text" && !attributes.includes('aria-label=""')
            ? [...found, { ...state, opacity: state.opacity * fill }]
            : found,
      };
    },
    { stack: [{ opacity: 1, data: {} }], found: [] },
  ).found;
}

/** Every visible text of a frame, in drawing order. */
export function getTextsFromMarkup(markup: string): Word[] {
  const states = _getTextStates(markup).filter(propGt("opacity", 0));
  const { texts } = getDrawnStockPaintFromMarkup(markup);
  if (states.length !== texts.length) {
    throw new Error(`${texts.length} texts, ${states.length} states`);
  }
  return texts.map((text, index) => {
    return {
      ...getLetterBoxFromDrawnText(text),
      label: text.label,
      fontSize: text.fontSize,
      ...states[index],
    };
  });
}
