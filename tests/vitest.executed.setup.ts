import { expect } from "vitest";
import { expectToHaveSameMembers } from "./expectToHaveSameMembers";

// Executed tests run under `environment: "node"`, so this setup file omits
// everything in `./vitest.setup.ts` that touches DOM globals (`window`,
// jest-dom matchers, React Testing Library cleanup). Environment loading from
// `.env.development` runs once in `./vitest.globalSetup.ts`.
expect.extend({
  toHaveSameMembers: expectToHaveSameMembers,
});
