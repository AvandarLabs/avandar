import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  getPaintedInkFromMarkup,
  getUnion,
  isInside,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  makeClassicTheme,
  makePresetStage,
  type StageOptions,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { InterpretedCaseDialogue } from "../InterpretedCaseDialogue";
import { defaultInput, fixtures } from "../InterpretedCaseDialogue.fixtures";
import { inputSchema, type Input } from "../InterpretedCaseDialogue.schema";

const [, , { input: DENSE }, { input: CHANGED }] = fixtures;
/** Words that only just fail to share a line, so texts take every line. */
const LOOSE: Input = {
  ...defaultInput,
  people: {
    participant: "WWWWWWWWWWW WWWWWWWWWWWW",
    worker: "WWWWWWWWWWW WWWWWWWWWWWW",
    interpreter: "WWWWWWWWWWW WWWWWWWWWWWW",
  },
  languages: {
    participant: "WWWWWWWWWW WWWWWWWWWWW",
    worker: "WWWWWWWWWW WWWWWWWWWWW",
  },
  turns: defaultInput.turns.map((turn) => {
    return {
      ...turn,
      originalText: "WWWWWWWWWWWWWWW WWWWWWWWWWWWWWW WWWWWWWWWWWWWWWW",
      interpretedText: "WWWWWWWWWWWWWWW WWWWWWWWWWWWWWW WWWWWWWWWWWWWWWW",
    };
  }),
  labels: {
    original: "WWWWWWWWWWWWWWWWWW WWWWWWWWWWWWWWWWWWW",
    interpreted: "WWWWWWWWWWWWWWWWWW WWWWWWWWWWWWWWWWWWW",
    example: "WWWWWWWWWWWWWWWWWW WWWWWWWWWWWWWWWWWWW",
  },
};
const UNBROKEN: Input = {
  ...defaultInput,
  turns: defaultInput.turns.map((turn) => {
    return {
      ...turn,
      originalText: "W".repeat(48),
      interpretedText: "W".repeat(48),
    };
  }),
};
/** Nothing but their shapes tells the two roles apart. */
const EQUAL: Input = {
  ...defaultInput,
  languages: { participant: "Demo language", worker: "Demo language" },
  labels: { ...defaultInput.labels, original: "Words", interpreted: "Words" },
};
/** A short word first, so what is left of a text takes a whole line. */
function _makeLateBreaks(letter: string): Input {
  const getText = (length: number): string => {
    return `${letter} ${letter.repeat(length - 2)}`;
  };
  const half = letter.repeat(18);
  const words = [10, 11, 11, 13]
    .map((length) => {
      return letter.repeat(length);
    })
    .join(" ");
  return {
    ...defaultInput,
    people: {
      participant: getText(24),
      worker: getText(24),
      interpreter: getText(24),
    },
    languages: { participant: getText(22), worker: getText(22) },
    turns: defaultInput.turns.map((turn) => {
      return { ...turn, originalText: words, interpretedText: words };
    }),
    labels: {
      original: `${half} ${half}`,
      interpreted: `${half} ${half}`,
      example: `${half} ${half}`,
    },
  };
}
const LATE = _makeLateBreaks("@");
const LATE_CJK = _makeLateBreaks("\u4f1a");
const BLANK: Input = {
  ...defaultInput,
  people: { participant: "", worker: "", interpreter: "" },
  languages: { participant: "", worker: "" },
  labels: { original: "", interpreted: "", example: "" },
};

/** Inputs every rule is checked on, by name. */
export const INPUTS = {
  default: defaultInput,
  changed: CHANGED,
  dense: DENSE,
  "dense-stacked": { ...DENSE, bubbleLayout: "stacked" },
  loose: LOOSE,
  "loose-stacked": { ...LOOSE, bubbleLayout: "stacked" },
  unbroken: UNBROKEN,
  late: LATE,
  "late-stacked": { ...LATE, bubbleLayout: "stacked" },
  "cjk-late": LATE_CJK,
  "cjk-late-stacked": { ...LATE_CJK, bubbleLayout: "stacked" },
  equal: EQUAL,
  "equal-stacked": { ...EQUAL, bubbleLayout: "stacked" },
  blank: BLANK,
  "blank-stacked": { ...BLANK, bubbleLayout: "stacked" },
} satisfies Record<string, Input>;

/** Names one of the inputs above. */
export type InputName = keyof typeof INPUTS;

/** Every input's name. */
export const INPUT_NAMES = Object.keys(INPUTS) as InputName[];

/** The inputs a theme's font has all characters of. */
export function getInputNames(themeName: string): InputName[] {
  return INPUT_NAMES.filter((name) => {
    return !(themeName.endsWith("-studio") && /^(dense|cjk)/.test(name));
  });
}

const STAGE = makePresetStage<Input>({
  presetId: "interpreted-case-dialogue",
  Preset: InterpretedCaseDialogue,
  inputSchema,
  themes: [
    // Below the tempo's own range, where only the order has to hold.
    makeClassicTheme({
      name: "tempo-0.75",
      semantic: { motion: { tempo: 0.75 } },
    }),
    makeClassicTheme({
      name: "data-line-height-5.2",
      semantic: { text: { graphic: { data: { lineHeight: 5.2 } } } },
    }),
    ...[0, 2, 60].map((duration) => {
      return makeClassicTheme({
        name: `reveal-in-${duration}`,
        semantic: { motion: { reveal: { duration } } },
      });
    }),
    makeClassicTheme({
      name: "round-card-corners",
      semantic: { corner: { card: 9999 } },
    }),
    {
      name: "thick-card-inter-studio",
      themeId: "inter-studio",
      patches: [
        {
          other: { video: { semantic: { stroke: { default: 12, scale: 3 } } } },
        },
      ],
    },
  ],
});

/** The dialogue under each of its themes. */
export const { themeNames, makeElement, draw, getMotion } = STAGE;

/** Who may be speaking or interpreting. */
export type Actor = "participant" | "worker" | "interpreter";

/** One wording's part in the dialogue, in the order they are said. */
export type Part = {
  speaker: "participant" | "worker";
  role: "original" | "interpreted";
  /** The frame its card is mounted on. */
  cue: number;
  /** The next card's cue, or the start of the final hold. */
  end: number;
  /** Who says it. */
  actor: Actor;
};

/** The four wordings with their cues. */
export const PARTS: readonly Part[] = [
  {
    speaker: "participant",
    role: "original",
    cue: 24,
    end: 44,
    actor: "participant",
  },
  {
    speaker: "participant",
    role: "interpreted",
    cue: 44,
    end: 80,
    actor: "interpreter",
  },
  { speaker: "worker", role: "original", cue: 80, end: 100, actor: "worker" },
  {
    speaker: "worker",
    role: "interpreted",
    cue: 100,
    end: 124,
    actor: "interpreter",
  },
];

/** One card as it is painted. */
export type DrawnCard = Part & {
  /** Its painted outline. Undefined while it has no ink. */
  box: Box | undefined;
  /** How thick its outline is. */
  line: number;
  opacity: number;
  /** Its texts from top to bottom. */
  labels: string[];
};

/** The parts of one drawn frame the dialogue is read from. */
export type DialogueFrame = {
  markup: string;
  ink: Ink[];
  texts: DrawnText[];
  cards: DrawnCard[];
  /** People, their arms, the table and the sightline. */
  scenery: Ink[];
  /** Whoever has an arm raised. */
  gesturing: Actor[];
};

function _readCard({
  part,
  markup,
  ink,
  texts,
}: Readonly<{
  part: Part;
  markup: string;
  ink: readonly Ink[];
  texts: readonly DrawnText[];
}>): DrawnCard {
  const outline = ink.filter(({ data }) => {
    return (
      "data-bubble" in data &&
      data["data-wording"] === part.role &&
      data["data-speaker"] === part.speaker
    );
  });
  const box = getUnion(outline);
  const inside = texts.filter((text) => {
    return box && isInside(text, box);
  });
  inside.sort((one, other) => {
    return one.top - other.top;
  });
  return {
    ...part,
    box,
    line: Number(
      markup.match(
        new RegExp(`data-wording="${part.role}"[^]*? stroke-width="([\\d.]+)"`),
      )?.[1],
    ),
    opacity: Math.max(
      0,
      ...outline.map(({ opacity }) => {
        return opacity;
      }),
    ),
    labels: inside.map(({ label }) => {
      return label;
    }),
  };
}

function _isGesture({
  data,
  actor,
}: Readonly<{ data: Ink["data"]; actor: Actor }>): boolean {
  return data["data-gesture"] === actor;
}

/** Draws one frame and finds the cards, the people and their gestures. */
export function readFrame(
  options: Readonly<StageOptions<Input>>,
): DialogueFrame {
  const markup = draw(options);
  const ink = getPaintedInkFromMarkup(markup);
  const { texts } = getDrawnStockPaintFromMarkup(markup);
  return {
    markup,
    ink,
    texts,
    cards: PARTS.map((part) => {
      return _readCard({ part, markup, ink, texts });
    }),
    scenery: ink.filter(({ data, bottom }) => {
      return (
        !("data-wording" in data) && !("data-card-link" in data) && bottom > 450
      );
    }),
    gesturing: (["participant", "worker", "interpreter"] as const).filter(
      (actor) => {
        return ink.some(({ data }) => {
          return _isGesture({ data, actor });
        });
      },
    ),
  };
}
