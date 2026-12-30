import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { OrderedLockAcquisition } from "../OrderedLockAcquisition";
import { DEFAULT_INPUT, FIXTURES } from "../OrderedLockAcquisition.fixtures";
import { inputSchema } from "../OrderedLockAcquisition.schema";
import type { Input } from "../OrderedLockAcquisition.schema";

/** Draws the preset under every theme its tests use. */
export const lockStage = makeCardStage<Input>({
  presetId: "ordered-lock-acquisition",
  Preset: OrderedLockAcquisition,
  inputSchema,
  typeSteps: ["3xs", "xs", "xl"],
});

/** Inputs by the turn and the order each one has. */
export const LOCK_INPUTS = {
  default: DEFAULT_INPUT,
  secondLeads: { ...DEFAULT_INPUT, firstOperationId: "two" },
  orderOff: { ...DEFAULT_INPUT, showOriginalOrder: false },
  minimum: FIXTURES[1].input,
  dense: FIXTURES[2].input,
  changed: FIXTURES[3].input,
  longNames: {
    ...DEFAULT_INPUT,
    resources: [
      { id: "warehouse1", label: "Warehouse supplies" },
      { id: "shipments2", label: "Outgoing shipments" },
    ],
    operations: [
      {
        id: "one",
        label: "Record a new delivery",
        requestedIds: ["warehouse1", "shipments2"],
      },
      {
        id: "two",
        label: "Send a parcel today",
        requestedIds: ["shipments2", "warehouse1"],
      },
    ],
  },
} satisfies Record<string, Input>;

/** One frame, of the default input unless another is named. */
export type LockShot = {
  input?: Input;
  frame: number;
  themeName?: string;
};

/** One frame's markup. */
export function drawLock({
  input = DEFAULT_INPUT,
  ...shot
}: Readonly<LockShot>): string {
  return lockStage.draw({ input, ...shot });
}

/** Ink that was already read, since the tests look at a frame many times. */
const INK = new Map<string, Ink[]>();

/** The painted ink of a frame that carries a data attribute. */
export function getLockInk({
  name,
  value,
  ...shot
}: Readonly<LockShot & Readonly<{ name: string; value?: string }>>): Ink[] {
  const key = JSON.stringify([shot.input, shot.frame, shot.themeName]);
  const ink = INK.get(key) ?? getPaintedInkFromMarkup(drawLock(shot));
  INK.set(key, ink);
  return ink.filter(({ data }) => {
    return value === undefined
      ? data[name] !== undefined
      : data[name] === value;
  });
}
