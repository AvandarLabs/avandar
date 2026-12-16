/** Shared config fixtures and log helpers for `NewPackageCli` tests. */

import * as fs from "node:fs";
import { Acclimate } from "@avandar/acclimate";
import type { vi } from "vitest";

/** Default `tsconfig.base.json` fixture content. */
export const MOCK_TSCONFIG: string = JSON.stringify(
  {
    compilerOptions: {
      paths: { "@utils": ["./packages/shared/utils/src/*"] },
    },
  },
  undefined,
  2,
);

/** Default `deno.json` fixture content. */
export const MOCK_DENO_JSON: string = JSON.stringify(
  {
    workspace: [
      "./packages/shared/clients",
      "./packages/shared/utils",
      "./supabase/functions/_shared",
      "./supabase/functions/healthz",
    ],
    imports: { "@utils/": "./packages/shared/utils/src/" },
  },
  undefined,
  2,
);

/** Default `.vscode/settings.json` fixture content. */
export const MOCK_VSCODE_SETTINGS: string = JSON.stringify(
  {
    "deno.enablePaths": [
      "./supabase/functions",
      "./shared",
      "./packages/shared/clients",
      "./packages/shared/utils",
    ],
  },
  undefined,
  2,
);

/** Default `tsconfig.app.json` fixture content. */
export const MOCK_TSCONFIG_APP: string = JSON.stringify(
  {
    include: [
      "src",
      "shared",
      "./packages/shared/clients/src",
      "./packages/shared/utils/src",
    ],
  },
  undefined,
  2,
);

/** Default edge-function `deno.json.template.txt` fixture content. */
export const MOCK_EDGE_FUNCTION_DENO_TEMPLATE: string = JSON.stringify(
  {
    imports: { "@utils/": "../../../packages/shared/utils/" },
  },
  undefined,
  2,
);

type MockPackageConfigReadsOverrides = {
  tsconfigBase?: string;
  tsconfigApp?: string;
  denoTemplate?: string;
  vscodeSettings?: string;
  denoJson?: string;
};

/** Stubs `fs.readFileSync` to serve package config fixtures with overrides. */
export function mockPackageConfigReads(
  overrides: Readonly<MockPackageConfigReadsOverrides> = {},
): void {
  const readFileSyncMock = fs.readFileSync as ReturnType<typeof vi.fn>;
  readFileSyncMock.mockImplementation((filePath: string) => {
    if (filePath.endsWith("tsconfig.base.json")) {
      return overrides.tsconfigBase ?? MOCK_TSCONFIG;
    }
    if (filePath.endsWith("tsconfig.app.json")) {
      return overrides.tsconfigApp ?? MOCK_TSCONFIG_APP;
    }
    if (filePath.endsWith("deno.json.template.txt")) {
      return overrides.denoTemplate ?? MOCK_EDGE_FUNCTION_DENO_TEMPLATE;
    }
    if (filePath.endsWith("settings.json")) {
      return overrides.vscodeSettings ?? MOCK_VSCODE_SETTINGS;
    }
    if (filePath.endsWith("deno.json")) {
      return overrides.denoJson ?? MOCK_DENO_JSON;
    }
    return "";
  });
}

/** Joins every argument recorded by the `Acclimate.log` spy. */
export function getCombinedAcclimateLogs(): string {
  const logCalls = (
    Acclimate.log as unknown as {
      mock: { calls: unknown[] };
    }
  ).mock.calls;
  return logCalls.flat().join("\n");
}
