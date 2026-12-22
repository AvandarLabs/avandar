import { match } from "ts-pattern";
import { assertXlsxFileReadable } from "@/clients/DuckDbClient/duckDbFileRegistry";
// oxlint-disable-next-line import/default -- Vite query has virtual default
import XlsxSniffWorker from "@/workers/xlsxSniff.worker?worker";
import type { XlsxSniffResult } from "@/workers/xlsxSniff.worker";

type SniffXlsxFileParams = {
  file: File;
  sheet?: string;
  hasHeader?: boolean;
  rowsToSkip?: number;
  maxPreviewRows: number;
  expectedOriginalNames?: readonly string[];
  signal?: AbortSignal;
};

function _waitForResult({
  params,
  worker,
  listeners,
}: {
  params: Readonly<SniffXlsxFileParams>;
  worker: Worker;
  listeners: AbortController;
}): Promise<XlsxSniffResult> {
  return new Promise<XlsxSniffResult>((resolve, reject) => {
    const listenerOptions = { signal: listeners.signal };
    worker.onmessage = (event) => {
      const reply: XlsxSniffResult | { type: "error"; message: string } =
        event.data;
      match(reply)
        .with({ type: "result" }, (result) => {
          resolve(result);
        })
        .with({ type: "error" }, (errorReply) => {
          reject(new Error(errorReply.message));
        })
        .exhaustive();
    };
    worker.onerror = (event) => {
      reject(new Error(event.message));
    };
    worker.onmessageerror = () => {
      reject(new Error("XLSX message error"));
    };
    params.signal?.addEventListener(
      "abort",
      () => {
        reject(params.signal?.reason);
      },
      listenerOptions,
    );
    const { signal, ...request } = params;
    worker.postMessage({ type: "sniff", ...request });
  });
}

/** Prepares a workbook in a dedicated worker, with cancellation and cleanup. */
export async function sniffXlsxFile(
  params: Readonly<SniffXlsxFileParams>,
): Promise<XlsxSniffResult> {
  assertXlsxFileReadable(params.file);
  params.signal?.throwIfAborted();
  const worker = new XlsxSniffWorker();
  const listeners = new AbortController();
  try {
    return await _waitForResult({ params, worker, listeners });
  } finally {
    listeners.abort();
    worker.onmessage = null;
    worker.onerror = null;
    worker.onmessageerror = null;
    worker.terminate();
  }
}
