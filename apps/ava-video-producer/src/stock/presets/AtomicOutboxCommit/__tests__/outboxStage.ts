import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { AtomicOutboxCommit } from "../AtomicOutboxCommit";
import { DEFAULT_INPUT, fixtures } from "../AtomicOutboxCommit.fixtures";
import { inputSchema } from "../AtomicOutboxCommit.schema";
import type { Input } from "../AtomicOutboxCommit.schema";

/** Draws the preset under every theme its tests use. */
export const outboxStage = makeCardStage<Input>({
  presetId: "atomic-outbox-commit",
  Preset: AtomicOutboxCommit,
  inputSchema,
  typeSteps: ["3xs", "xs", "md", "xl", "2xl"],
});

const { change } = DEFAULT_INPUT;

/** Inputs by the story each one tells. */
export const OUTBOX_INPUTS = {
  default: DEFAULT_INPUT,
  abort: { ...DEFAULT_INPUT, outcome: "abort" },
  hiddenId: { ...DEFAULT_INPUT, showIdentifier: false },
  minimum: fixtures[1].input,
  dense: fixtures[2].input,
  denseAbort: { ...fixtures[2].input, outcome: "abort" },
  changed: fixtures[3].input,
  /** Letters of several code points, which no frame may cut. */
  joined: {
    ...DEFAULT_INPUT,
    change: { ...change, after: "e\u0301👩‍👩‍👧 n\u0303\t🇲🇽 z" },
  },
} satisfies Record<string, Input>;
