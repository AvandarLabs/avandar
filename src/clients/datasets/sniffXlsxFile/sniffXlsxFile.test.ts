import { describe, expect, it, vi } from "vitest";
import { sniffXlsxFile } from "./sniffXlsxFile";

type FakeWorkerInstance = {
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: ((event: { message: string }) => void) | null;
  onmessageerror: (() => void) | null;
  postMessage: ReturnType<typeof vi.fn>;
  terminate: ReturnType<typeof vi.fn>;
};
const instances = vi.hoisted((): FakeWorkerInstance[] => {
  return [];
});

vi.mock("@/workers/xlsxSniff.worker?worker", () => {
  return {
    default: function FakeWorker() {
      const worker = {
        onmessage: null,
        onerror: null,
        onmessageerror: null,
        postMessage: vi.fn(),
        terminate: vi.fn(),
      };
      instances.push(worker);
      return worker;
    },
  };
});

describe("sniffXlsxFile", () => {
  it("terminates and removes listeners when a workbook is cancelled", async () => {
    const controller = new AbortController();
    const pending = sniffXlsxFile({
      file: new File(["xlsx"], "file.xlsx"),
      maxPreviewRows: 200,
      signal: controller.signal,
    });
    const worker = instances.at(-1)!;
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(worker.terminate).toHaveBeenCalledOnce();
    expect(worker.onmessage).toBeNull();
    expect(worker.onerror).toBeNull();
    expect(worker.onmessageerror).toBeNull();
  });

  it("rejects a legacy workbook before spawning a worker", async () => {
    const previousWorkerCount = instances.length;
    await expect(
      sniffXlsxFile({
        file: new File(["legacy"], "legacy.xls"),
        maxPreviewRows: 0,
      }),
    ).rejects.toThrow("legacy .xls");
    expect(instances).toHaveLength(previousWorkerCount);
  });

  it("terminates on a worker message decoding failure", async () => {
    const pending = sniffXlsxFile({
      file: new File(["xlsx"], "file.xlsx"),
      maxPreviewRows: 0,
    });
    const worker = instances.at(-1)!;
    worker.onmessageerror?.();
    await expect(pending).rejects.toThrow();
    expect(worker.terminate).toHaveBeenCalledOnce();
  });
});
