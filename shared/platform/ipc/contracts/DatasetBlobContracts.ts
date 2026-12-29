import { defineIpcContract } from "$/platform/ipc/contracts/defineIpcContract.ts";

/**
 * Filesystem-backed `DatasetBlobStore` contracts. Bytes are transported as
 * base64 strings over Electrobun's stdin/stdout IPC, so files over 50MB will
 * need a streaming variant. The Bun-main handlers live in
 * `apps/desktop/main/ipc/dataset-blob.ts` and call into
 * `apps/desktop/main/services/FileSystemDatasetBlobStore.ts`.
 */
export const DatasetBlobContracts = {
  /** Put exposed by `DatasetBlobContracts`. */
  put: defineIpcContract<
    { key: string; bytesBase64: string },
    { bytesWritten: number }
  >("datasetBlob.put"),
  /** Get exposed by `DatasetBlobContracts`. */
  get: defineIpcContract<{ key: string }, { bytesBase64: string }>(
    "datasetBlob.get",
  ),
  /** Delete exposed by `DatasetBlobContracts`. */
  delete: defineIpcContract<{ key: string }, { deleted: boolean }>(
    "datasetBlob.delete",
  ),
  /** Exists exposed by `DatasetBlobContracts`. */
  exists: defineIpcContract<{ key: string }, { exists: boolean }>(
    "datasetBlob.exists",
  ),
  /** List exposed by `DatasetBlobContracts`. */
  list: defineIpcContract<{ prefix: string }, { keys: string[] }>(
    "datasetBlob.list",
  ),
  /** Stat exposed by `DatasetBlobContracts`. */
  stat: defineIpcContract<
    { key: string },
    {
      // null (not undefined) because the JSON wire envelope drops undefined
      // properties, and matches the `DatasetBlobStore.stat` return.
      stat: {
        sizeBytes: number;
        mtimeMs: number;
      } | null;
    }
  >("datasetBlob.stat"),
} as const;
