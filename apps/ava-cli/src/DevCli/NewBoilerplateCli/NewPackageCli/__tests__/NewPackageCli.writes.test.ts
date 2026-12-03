/** Config-writing tests for `writeNewPackageBoilerplate`. */

import * as fs from "node:fs";
import { Acclimate } from "@avandar/acclimate";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockPackageConfigReads } from "./NewPackageCli.fixtures";

vi.mock("../../../../utils/writeFileFromTemplate/writeFileFromTemplate", () => {
  return { writeFileFromTemplate: vi.fn() };
});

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

describe("writeNewPackageBoilerplate (writes)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(Acclimate, "log").mockImplementation(() => {});
    (fs.existsSync as ReturnType<typeof vi.fn>).mockReturnValue(true);
    mockPackageConfigReads();
  });

  it("calls writeFileFromTemplate for each file", async () => {
    const { writeFileFromTemplate } =
      await import("../../../../utils/writeFileFromTemplate/writeFileFromTemplate");
    const { writeNewPackageBoilerplate } =
      await import("../writeNewPackageBoilerplate");

    writeNewPackageBoilerplate({
      packageName: "my-lib",
      packageType: "shared",
    });

    const mock = writeFileFromTemplate as ReturnType<typeof vi.fn>;
    expect(mock).toHaveBeenCalledTimes(5);

    const calls = mock.mock.calls as Array<[Record<string, string>]>;
    const outputFiles = calls.map((call) => {
      return `${call[0].outputDir}/${call[0].outputFileName}`;
    });

    expect(outputFiles).toContain("packages/shared/my-lib/package.json");
    expect(outputFiles).toContain("packages/shared/my-lib/tsconfig.json");
    expect(outputFiles).toContain("packages/shared/my-lib/vitest.config.ts");
    expect(outputFiles).toContain("packages/shared/my-lib/src/helloWorld.ts");
    expect(outputFiles).toContain("packages/shared/my-lib/src/index.ts");
  });

  it("writes the alias to tsconfig.base.json", async () => {
    const { writeNewPackageBoilerplate } =
      await import("../writeNewPackageBoilerplate");

    writeNewPackageBoilerplate({
      packageName: "my-lib",
      packageType: "shared",
    });

    const writeMock = fs.writeFileSync as ReturnType<typeof vi.fn>;
    const tsconfigWrite = writeMock.mock.calls.find((call: unknown[]) => {
      return (
        typeof call[0] === "string" && call[0].endsWith("tsconfig.base.json")
      );
    }) as [string, string, string] | undefined;

    expect(tsconfigWrite).toBeDefined();

    const written = JSON.parse(tsconfigWrite![1]) as {
      compilerOptions: { paths: Record<string, string[]> };
    };
    expect(written.compilerOptions.paths["@my-lib"]).toEqual([
      "./packages/shared/my-lib/src/index.ts",
    ]);
    expect(written.compilerOptions.paths["@my-lib/*"]).toEqual([
      "./packages/shared/my-lib/src/*",
    ]);
  });

  it("adds the package src to tsconfig.app.json include", async () => {
    const { writeNewPackageBoilerplate } =
      await import("../writeNewPackageBoilerplate");

    writeNewPackageBoilerplate({
      packageName: "my-lib",
      packageType: "shared",
    });

    const writeMock = fs.writeFileSync as ReturnType<typeof vi.fn>;
    const appWrite = writeMock.mock.calls.find((call: unknown[]) => {
      return (
        typeof call[0] === "string" && call[0].endsWith("tsconfig.app.json")
      );
    }) as [string, string, string] | undefined;

    expect(appWrite).toBeDefined();

    const written = JSON.parse(appWrite![1]) as { include: string[] };
    expect(written.include[written.include.length - 1]).toBe(
      "./packages/shared/my-lib/src",
    );
  });

  it("writes the alias to deno.json", async () => {
    const { writeNewPackageBoilerplate } =
      await import("../writeNewPackageBoilerplate");

    writeNewPackageBoilerplate({
      packageName: "my-lib",
      packageType: "shared",
    });

    const writeMock = fs.writeFileSync as ReturnType<typeof vi.fn>;
    const denoWrites = writeMock.mock.calls.filter((call: unknown[]) => {
      return typeof call[0] === "string" && call[0].endsWith("deno.json");
    }) as Array<[string, string, string]>;

    expect(denoWrites.length).toBeGreaterThan(0);

    const imports = Object.assign(
      {},
      ...denoWrites.map((call) => {
        return (JSON.parse(call[1]) as { imports?: Record<string, string> })
          .imports;
      }),
    ) as Record<string, string>;

    expect(imports["@my-lib/"]).toBe("./packages/shared/my-lib/src/");
    expect(imports["@avandar/my-lib"]).toBe(
      "./packages/shared/my-lib/src/index.ts",
    );
  });

  it("adds the package to deno.json workspace after the last ./packages/ entry", async () => {
    const { writeNewPackageBoilerplate } =
      await import("../writeNewPackageBoilerplate");

    writeNewPackageBoilerplate({
      packageName: "my-lib",
      packageType: "shared",
    });

    const writeMock = fs.writeFileSync as ReturnType<typeof vi.fn>;
    const denoWrites = writeMock.mock.calls.filter((call: unknown[]) => {
      return typeof call[0] === "string" && call[0].endsWith("deno.json");
    }) as Array<[string, string, string]>;

    const workspaceWrite = denoWrites.find((call) => {
      const parsed = JSON.parse(call[1]) as { workspace?: string[] };
      return parsed.workspace?.includes("./packages/shared/my-lib");
    });

    expect(workspaceWrite).toBeDefined();

    const written = JSON.parse(workspaceWrite![1]) as { workspace: string[] };
    const newIndex = written.workspace.indexOf("./packages/shared/my-lib");
    expect(newIndex).not.toBe(-1);
    expect(written.workspace[newIndex - 1]).toBe("./packages/shared/utils");
    expect(written.workspace[newIndex + 1]).toBe(
      "./supabase/functions/_shared",
    );
  });

  it("adds the package to .vscode/settings.json deno.enablePaths", async () => {
    const { writeNewPackageBoilerplate } =
      await import("../writeNewPackageBoilerplate");

    writeNewPackageBoilerplate({
      packageName: "my-lib",
      packageType: "shared",
    });

    const writeMock = fs.writeFileSync as ReturnType<typeof vi.fn>;
    const settingsWrite = writeMock.mock.calls.find((call: unknown[]) => {
      return typeof call[0] === "string" && call[0].endsWith("settings.json");
    }) as [string, string, string] | undefined;

    expect(settingsWrite).toBeDefined();

    const written = JSON.parse(settingsWrite![1]) as {
      "deno.enablePaths": string[];
    };
    const paths = written["deno.enablePaths"];
    expect(paths[paths.length - 1]).toBe("./packages/shared/my-lib");
  });

  it("writes the alias to deno.json.template.txt with relative path", async () => {
    const { writeNewPackageBoilerplate } =
      await import("../writeNewPackageBoilerplate");

    writeNewPackageBoilerplate({
      packageName: "my-lib",
      packageType: "shared",
    });

    const writeMock = fs.writeFileSync as ReturnType<typeof vi.fn>;
    const templateWrites = writeMock.mock.calls.filter((call: unknown[]) => {
      return (
        typeof call[0] === "string" &&
        call[0].endsWith("deno.json.template.txt")
      );
    }) as Array<[string, string, string]>;

    expect(templateWrites.length).toBeGreaterThan(0);

    const imports = Object.assign(
      {},
      ...templateWrites.map((call) => {
        return (JSON.parse(call[1]) as { imports?: Record<string, string> })
          .imports;
      }),
    ) as Record<string, string>;

    expect(imports["@my-lib/"]).toBe("../../../packages/shared/my-lib/src/");
    expect(imports["@avandar/my-lib"]).toBe(
      "../../../packages/shared/my-lib/src/index.ts",
    );
  });
});
