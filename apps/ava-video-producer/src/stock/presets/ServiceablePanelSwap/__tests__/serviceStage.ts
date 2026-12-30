import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { ServiceablePanelSwap } from "../ServiceablePanelSwap";
import { DEFAULT_INPUT, FIXTURES } from "../ServiceablePanelSwap.fixtures";
import { inputSchema } from "../ServiceablePanelSwap.schema";
import type { Input } from "../ServiceablePanelSwap.schema";

/** Draws the preset under every theme its tests use. */
export const serviceStage = makeCardStage<Input>({
  presetId: "serviceable-panel-swap",
  Preset: ServiceablePanelSwap,
  inputSchema,
  typeSteps: ["xs", "md", "xl"],
});

const { modules, replacement } = DEFAULT_INPUT;

/** Four parts in a cabinet without a guide, with one of them replaced. */
function _makeFourParts(targetModuleId: string): Input {
  return {
    ...DEFAULT_INPUT,
    modules: [...modules, { id: "power", label: "Power unit" }],
    replacement: { targetModuleId, id: "part-b", label: "Revised part" },
    enclosure: "cabinet",
    showConnectorGuide: false,
  };
}

/** Inputs by the place the replaced part has. */
export const SERVICE_INPUTS = {
  default: DEFAULT_INPUT,
  minimum: FIXTURES[1].input,
  dense: FIXTURES[2].input,
  changed: FIXTURES[3].input,
  outputOnly: {
    ...DEFAULT_INPUT,
    replacement: {
      ...replacement,
      targetModuleId: "output",
      id: "output-b",
      label: "Revised output",
    },
  },
  fourFirst: _makeFourParts("input"),
  fourLast: _makeFourParts("power"),
  noGuide: { ...DEFAULT_INPUT, showConnectorGuide: false },
} satisfies Record<string, Input>;

type Shot = { input?: Input; frame: number; themeName?: string };

/** One frame, of the default input unless another is named. */
export function drawService({
  input = DEFAULT_INPUT,
  ...shot
}: Readonly<Shot>): string {
  return serviceStage.draw({ input, ...shot });
}

/** Ink that was already read, since the tests look at a frame many times. */
const INK = new Map<string, Ink[]>();

function _getInk({
  input = DEFAULT_INPUT,
  frame,
  themeName,
}: Readonly<Shot>): Ink[] {
  const key = JSON.stringify([input, frame, themeName]);
  const ink =
    INK.get(key) ??
    getPaintedInkFromMarkup(drawService({ input, frame, themeName }));
  INK.set(key, ink);
  return ink;
}

/** The painted ink of a frame that carries a data attribute. */
export function getServiceInk({
  name,
  value,
  ...shot
}: Readonly<Shot & Readonly<{ name: string; value?: string }>>): Ink[] {
  return _getInk(shot).filter(({ data }) => {
    return value === undefined
      ? data[name] !== undefined
      : data[name] === value;
  });
}
