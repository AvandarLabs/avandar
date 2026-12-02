/** Skip and package-type guard tests for `writeNewPackageBoilerplate`. */

import * as fs from "node:fs";
import { Acclimate } from "@avandar/acclimate";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getCombinedAcclimateLogs,
  mockPackageConfigReads,
} from "./NewPackageCli.fixtures";

vi.mock(
  "../../../../utils/writeFileFromTemplate/writeFileFromTemplate",
  () => {
    return { writeFileFromTemplate: vi.fn() };
  },
);

vi.mock("node:fs", async () => {
  const actual = await vi.importActual<typeof import("node:fs")>("node:fs");
  return {
    ...actual,
    default: {
      ...actual,
      existsSync: vi.fn(),
      readFileSync: vi.fn(),
      writeFileSync: vi.fn(),
    },
    existsSync: vi.fn(),
    readFileSync: vi.fn(),
    writeFileSync: vi.fn(),
  };
});

describe("writeNewPackageBoilerplate (skips and logging)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(Acclimate, "log").mockImplementation(() => {});
    (fs.existsSync as ReturnType<typeof vi.fn>).mockReturnValue(true);
    mockPackageConfigReads();
  });

  it("skips tsconfig alias when it already exists", async () => {
    mockPackageConfigReads({
      tsconfigBase: JSON.stringify({
        compilerOptions: {
          paths: { "@my-lib/*": ["./packages/shared/my-lib/src/*"] },
        },
      }),
    });

    const { writeNewPackageBoilerplate } =
      await import("../writeNewPackageBoilerplate");
    writeNewPackageBoilerplate({
      packageName: "my-lib",
      packageType: "shared",
    });

    expect(getCombinedAcclimateLogs()).toContain(
      "⚠️ tsconfig.base.json already has alias",
    );
  });

  it("skips tsconfig.app.json include when entry already exists", async () => {
    mockPackageConfigReads({
      tsconfigApp: JSON.stringify({
        include: ["src", "./packages/shared/my-lib/src"],
      }),
    });

    const { writeNewPackageBoilerplate } =
      await import("../writeNewPackageBoilerplate");
    writeNewPackageBoilerplate({
      packageName: "my-lib",
      packageType: "shared",
    });

    expect(getCombinedAcclimateLogs()).toContain(
      "⚠️ tsconfig.app.json already has",
    );
  });

  it("skips deno.json workspace when entry already exists", async () => {
    mockPackageConfigReads({
      denoJson: JSON.stringify({
        workspace: [
          "./packages/shared/utils",
          "./packages/shared/my-lib",
          "./supabase/functions/_shared",
        ],
        imports: { "@utils/": "./packages/shared/utils/src/" },
      }),
    });

    const { writeNewPackageBoilerplate } =
      await import("../writeNewPackageBoilerplate");
    writeNewPackageBoilerplate({
      packageName: "my-lib",
      packageType: "shared",
    });

    expect(getCombinedAcclimateLogs()).toContain(
      "⚠️ deno.json workspace already has",
    );
  });

  it("skips .vscode/settings.json when path already exists", async () => {
    mockPackageConfigReads({
      vscodeSettings: JSON.stringify({
        "deno.enablePaths": ["./packages/shared/my-lib"],
      }),
    });

    const { writeNewPackageBoilerplate } =
      await import("../writeNewPackageBoilerplate");
    writeNewPackageBoilerplate({
      packageName: "my-lib",
      packageType: "shared",
    });

    expect(getCombinedAcclimateLogs()).toContain(
      "⚠️ .vscode/settings.json already has",
    );
  });

  it("logs success messages", async () => {
    const { writeNewPackageBoilerplate } =
      await import("../writeNewPackageBoilerplate");
    writeNewPackageBoilerplate({
      packageName: "my-lib",
      packageType: "shared",
    });

    const logs = getCombinedAcclimateLogs();
    expect(logs).toContain("📦 Created package in: packages/shared/my-lib");
    expect(logs).toContain("✅ Registered alias: @my-lib");
  });

  it("does not write deno.json for node packages", async () => {
    const { writeNewPackageBoilerplate } =
      await import("../writeNewPackageBoilerplate");
    writeNewPackageBoilerplate({ packageName: "my-tool", packageType: "node" });

    const writeMock = fs.writeFileSync as ReturnType<typeof vi.fn>;
    const denoWrites = writeMock.mock.calls.filter((call: unknown[]) => {
      return typeof call[0] === "string" && call[0].endsWith("deno.json");
    });
    expect(denoWrites.length).toBe(0);
  });
});
