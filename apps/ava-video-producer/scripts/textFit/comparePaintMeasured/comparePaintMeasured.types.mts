/** What one preset, theme and input produced. */
export type GateRow = {
  key: string;
  themeId: string;
  stressId: string;
  inputId: string;
  isShipped: boolean;
  isInvalid: boolean;
  isOk: boolean;
  issues: string[];
  hasDrawThrown: boolean;
  frameHashes: string[];
  textPositions: string[];
};

/** One input to evaluate: a shipped one or a stress mutation. */
export type GateInput = { inputId: string; input: unknown; isShipped: boolean };

/** Rows that broke each gate, and rows that pass now but did not before. */
export type GateResult = {
  classicMarkup: string[];
  classicVerdict: string[];
  curatedStricter: string[];
  curatedPositions: string[];
  drawsFailingInput: string[];
  throwsOnPassingInput: string[];
  curatedLoosened: { key: string; baselineIssues: string[] }[];
  stressChanged: { key: string; before: string[]; after: string[] }[];
};
