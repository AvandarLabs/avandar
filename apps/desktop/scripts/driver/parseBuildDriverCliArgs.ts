/*
 * CLI argument parsing for the `driver:build` package script.
 */

import {
  isDriverBuildFlavor,
  parseDriverTargetTriple,
} from "./driverStageHelpers";
import {
  DRIVER_SERVICE_NAME_BY_FLAG,
  makeDriverServiceEnv,
} from "./makeDriverServiceEnv";
import type {
  DriverBuildFlavor,
  DriverTargetTriple,
} from "./driverStageHelpers";
import type { DriverServiceOverrides } from "./makeDriverServiceEnv";

type CliParseState = {
  target: string | undefined;
  flavor: string;
  forceRebuild: boolean;
  services: DriverServiceOverrides | undefined;
  skipNext: boolean;
};

function _didApplyServiceToken(
  options: Readonly<{
    state: CliParseState;
    token: string;
    nextToken: string | undefined;
  }>,
): boolean {
  const { state, token, nextToken } = options;
  const eqIndex = token.indexOf("=");
  const flag = eqIndex > 0 ? token.slice(0, eqIndex) : token;
  const name = DRIVER_SERVICE_NAME_BY_FLAG.get(flag);
  if (name === undefined) {
    return false;
  }
  const value = eqIndex > 0 ? token.slice(eqIndex + 1) : nextToken;
  if (value === undefined) {
    throw new Error(`Missing value for ${flag}`);
  }
  state.services = { ...state.services, [name]: value };
  state.skipNext = eqIndex <= 0;
  return true;
}

function _applyCliToken(
  options: Readonly<{
    state: CliParseState;
    tokens: readonly string[];
    token: string;
    index: number;
  }>,
): void {
  const { state, tokens, token, index } = options;
  if (state.skipNext) {
    state.skipNext = false;
    return;
  }
  if (token === "--") {
    return;
  }
  if (token === "--no-cache") {
    state.forceRebuild = true;
    return;
  }
  if (token === "--target") {
    state.target = tokens[index + 1];
    state.skipNext = true;
    return;
  }
  if (token.startsWith("--target=")) {
    state.target = token.slice("--target=".length);
    return;
  }
  if (token === "--flavor") {
    state.flavor = tokens[index + 1] ?? "";
    state.skipNext = true;
    return;
  }
  if (token.startsWith("--flavor=")) {
    state.flavor = token.slice("--flavor=".length);
    return;
  }
  if (_didApplyServiceToken({ state, token, nextToken: tokens[index + 1] })) {
    return;
  }
  throw new Error(`Unknown driver:build argument: ${token}`);
}

/** Parses CLI arguments accepted by the `driver:build` package script. */
export function parseBuildDriverCliArgs(argv: readonly string[]): {
  target: DriverTargetTriple;
  flavor: DriverBuildFlavor;
  forceRebuild: boolean;
  services?: DriverServiceOverrides;
} {
  const tokens = argv.filter((token, index) => {
    return !(token === "--" && index === 0);
  });
  const state: CliParseState = {
    target: undefined,
    flavor: "driver",
    forceRebuild: false,
    services: undefined,
    skipNext: false,
  };
  tokens.forEach((token, index) => {
    _applyCliToken({ state, tokens, token, index });
  });
  if (state.target === undefined || state.target.length === 0) {
    throw new Error("Missing required --target <triple> argument");
  }
  const target = parseDriverTargetTriple(state.target);
  if (!isDriverBuildFlavor(state.flavor)) {
    throw new Error(
      `Unsupported driver flavor "${state.flavor}". Expected driver or driver-crash`,
    );
  }
  // Refuse an address outside this computer before any other work starts.
  makeDriverServiceEnv(state.services);
  return {
    target,
    flavor: state.flavor,
    forceRebuild: state.forceRebuild,
    services: state.services,
  };
}
