import { describe, expect, it } from "vitest";
import { runProcess } from "./runProcess";

describe("runProcess", () => {
  it("returns the exit status and both output streams", async () => {
    const result = await runProcess(process.execPath, [
      "-e",
      "process.stdout.write('out'); process.stderr.write('err'); process.exit(3);",
    ]);
    expect(result).toEqual({
      status: 3,
      signal: null,
      stdout: "out",
      stderr: "err",
      error: undefined,
    });
  });

  it("returns a missing binary as an error instead of throwing", async () => {
    const result = await runProcess("./no-such-binary-for-runProcess", []);
    expect(result.status).toBeNull();
    expect(result.error).toMatchObject({ code: "ENOENT" });
  });

  it("runs the child in the given working directory", async () => {
    const result = await runProcess(
      process.execPath,
      ["-e", "process.stdout.write(process.cwd())"],
      { cwd: import.meta.dirname },
    );
    expect(result.stdout).toBe(import.meta.dirname);
  });

  it("passes the given environment to the child", async () => {
    const result = await runProcess(
      process.execPath,
      ["-e", "process.stdout.write(process.env.RUN_PROCESS_PROBE ?? '')"],
      { env: { ...process.env, RUN_PROCESS_PROBE: "seen" } },
    );
    expect(result.stdout).toBe("seen");
  });

  it("kills a child that outlives its timeout and reports ETIMEDOUT", async () => {
    const result = await runProcess(
      process.execPath,
      ["-e", "setTimeout(() => {}, 10_000)"],
      { timeout: 100 },
    );
    expect(result.signal).toBe("SIGTERM");
    expect(result.error).toMatchObject({ code: "ETIMEDOUT" });
  });

  it("keeps the event loop turning while the child runs", async () => {
    let timerFired = false;
    setTimeout(() => {
      timerFired = true;
    }, 0);
    const result = await runProcess(process.execPath, [
      "-e",
      "setTimeout(() => {}, 300)",
    ]);
    expect(result.status).toBe(0);
    expect(timerFired).toBe(true);
  });
});
