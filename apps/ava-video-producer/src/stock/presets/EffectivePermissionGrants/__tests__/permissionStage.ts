import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { EffectivePermissionGrants } from "../EffectivePermissionGrants";
import { DEFAULT_INPUT, fixtures } from "../EffectivePermissionGrants.fixtures";
import { inputSchema } from "../EffectivePermissionGrants.schema";
import type { Input } from "../EffectivePermissionGrants.schema";

/** Draws the preset under every theme its tests use. */
export const permissionStage = makeCardStage<Input>({
  presetId: "effective-permission-grants",
  Preset: EffectivePermissionGrants,
  inputSchema,
  typeSteps: ["3xs", "xs", "md", "xl", "2xl"],
});

const [app, team, direct] = DEFAULT_INPUT.grants;
const dense = fixtures[2].input;

/** Inputs by the story each one tells. */
export const PERMISSION_INPUTS = {
  default: DEFAULT_INPUT,
  dense,
  changed: fixtures[3].input,
  none: fixtures[4].input,
  directAdmin: fixtures[5].input,
  hidden: { ...DEFAULT_INPUT, showExcludedGrants: false },
  bothReasons: {
    ...DEFAULT_INPUT,
    grants: [{ ...app, eligible: false }, team, direct],
  },
  /** Every lane has a reason to give, one has two, and all roles are used. */
  allReasons: {
    ...DEFAULT_INPUT,
    grants: [
      { ...app, eligible: false, role: "admin" },
      { ...direct, id: "b", role: "viewer" },
      { ...app, id: "c", role: "viewer", eligible: false },
      { ...app, id: "d", role: "editor" },
      { ...direct, id: "e", role: "admin" },
    ],
  },
  /** Two best grants with an excluded one of the same role between them. */
  tied: {
    ...DEFAULT_INPUT,
    grants: [
      { ...team, id: "one", role: "editor" },
      app,
      { ...team, id: "two", role: "editor" },
      team,
      direct,
    ],
  },
} satisfies Record<string, Input>;
