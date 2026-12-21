import { prepareXlsx } from "@/workers/xlsxSniff/prepareXlsx/prepareXlsx";
import type {
  PreparedXlsx,
  XlsxInput,
} from "@/workers/xlsxSniff/prepareXlsx/prepareXlsx";

type SniffRequest = Omit<XlsxInput, "bytes"> & { type: "sniff"; file: File };

/** Typed preparation returned by the workbook worker to sniffXlsxFile. */
export type XlsxSniffResult = { type: "result" } & PreparedXlsx;

type SniffResponse = XlsxSniffResult | { type: "error"; message: string };

self.addEventListener("message", async (event: MessageEvent<SniffRequest>) => {
  const req = event.data;
  if (req.type !== "sniff") {
    return;
  }
  try {
    if (req.file.size > 200 * 1024 * 1024) {
      throw new Error("Workbook exceeds 200 MiB");
    }
    const bytes = await req.file.arrayBuffer();
    const signature = new Uint8Array(bytes, 0, Math.min(4, bytes.byteLength));
    if (signature[0] !== 0x50 || signature[1] !== 0x4b) {
      throw new Error("Expected an XLSX workbook");
    }
    const reply: SniffResponse = {
      type: "result",
      ...prepareXlsx({ ...req, bytes }),
    };
    (self as DedicatedWorkerGlobalScope).postMessage(reply);
  } catch (error) {
    const reply: SniffResponse = {
      type: "error",
      message: error instanceof Error ? error.message : String(error),
    };
    (self as DedicatedWorkerGlobalScope).postMessage(reply);
  } finally {
    (self as DedicatedWorkerGlobalScope).close();
  }
});
