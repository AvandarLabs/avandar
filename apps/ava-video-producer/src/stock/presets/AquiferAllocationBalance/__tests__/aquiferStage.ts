import { propEq } from "@avandar/utils";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedInkFromMarkup } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { AquiferAllocationBalance } from "../AquiferAllocationBalance";
import { DEFAULT_INPUT, fixtures } from "../AquiferAllocationBalance.fixtures";
import { inputSchema, type Input } from "../AquiferAllocationBalance.schema";
import type { Ink } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

/** Draws the preset under every theme its tests use. */
export const aquiferStage = makeCardStage<Input>({
  presetId: "aquifer-allocation-balance",
  Preset: AquiferAllocationBalance,
  inputSchema,
  typeSteps: ["3xs", "md"],
});

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

const LONG_NAME = "Withdrawal at the west gate";

/** Inputs by what each one shows. */
export const AQUIFER_INPUTS = {
  /** 1000, 120 in, 150 of 200 and 30 out, which leaves 940. */
  default: DEFAULT_INPUT,
  /** 50 of 200 are approved, so 1040 are left, more than at the start. */
  lowerApproval: {
    ...DEFAULT_INPUT,
    flows: { ...DEFAULT_INPUT.flows, approvedWithdrawalM3: 50 },
  },
  /** Fractions: 0.5 rises to the full 2 and falls to 1. */
  changed: _getFixture("changed"),
  dense: _getFixture("dense"),
  /** Nothing flows, and the refused share is not shown. */
  minimum: _getFixture("minimum"),
  /** Nothing flows, and all of a large request is refused. */
  zeroApproval: _getFixture("zero-approval-visible"),
  finalZero: _getFixture("final-zero"),
  rechargeCapacity: _getFixture("recharge-capacity"),
  /** Nothing is requested at all. */
  zeroRequest: {
    ...DEFAULT_INPUT,
    flows: {
      ...DEFAULT_INPUT.flows,
      requestedWithdrawalM3: 0,
      approvedWithdrawalM3: 0,
    },
  },
  /** The largest amounts, with long names. */
  largest: {
    ...DEFAULT_INPUT,
    aquifer: { initialM3: 500000, diagramCapacityM3: 1000000 },
    flows: {
      rechargeM3: 499999.5,
      naturalOutflowM3: 0.5,
      requestedWithdrawalM3: 1000000,
      approvedWithdrawalM3: 999999,
    },
    copy: {
      ...DEFAULT_INPUT.copy,
      initial: LONG_NAME,
      recharge: LONG_NAME,
      naturalOutflow: LONG_NAME,
      requested: LONG_NAME,
      approved: LONG_NAME,
      unallocated: LONG_NAME,
      final: LONG_NAME,
      unit: "acre-ft.",
    },
  },
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at all of them. */
export const AQUIFER_INPUT_NAMES = Object.keys(AQUIFER_INPUTS) as ReadonlyArray<
  keyof typeof AQUIFER_INPUTS
>;

/** One frame, of the default input under Classic unless named. */
export type Shot = {
  frame: number;
  input?: Input;
  themeName?: string;
};

/** Draws one frame. */
export function drawAquifer({
  input = AQUIFER_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return aquiferStage.draw({ input, ...shot });
}

/** Every amount a frame shows, as a sorted list without the key numbers. */
export function listAmounts(shot: Readonly<Shot>): string[] {
  return getWordsFromMarkup(drawAquifer(shot))
    .map(({ label }) => {
      return label;
    })
    .filter((label) => {
      return /^[+-]?\d[\d.e+-]*$/u.test(label) && !/^[1-4]$/u.test(label);
    })
    .sort();
}

/** Everything a frame paints under one mark, or under one value of it. */
export function getMarkedInk({
  markup,
  name,
  value,
}: Readonly<{ markup: string; name: string; value?: string }>): Ink[] {
  return getPaintedInkFromMarkup(markup).filter(({ data }) => {
    return value === undefined
      ? data[name] !== undefined
      : data[name] === value;
  });
}

/** How high the water stands over the bottom of the tank. */
export function getLevel(shot: Readonly<Shot>): number {
  const [fill] = drawAquifer(shot).match(/<rect[^>]*data-aquifer-fill[^>]*>/)!;
  return Number(fill.match(/ height="([^"]*)"/)![1]);
}

/** The dense input holds characters that the studio fonts do not have. */
export function getPaintThemesForInput(name: string): string[] {
  return aquiferStage.paintThemes.filter((themeName) => {
    return name !== "dense" || !themeName.includes("studio");
  });
}
