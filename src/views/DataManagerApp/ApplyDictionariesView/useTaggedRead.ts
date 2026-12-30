import { useEffect, useState } from "react";
import { LocationReadScopeGuard } from "@/lib/datasetLocations/LocationReadScopeGuard/LocationReadScopeGuard";
import { Logger } from "@/utils/Logger";

/** Where a read tagged with a key has got to. */
export type TaggedRead<Result> =
  | { status: "reading" }
  | { status: "ready"; result: Result }
  | { status: "failed" };

type StartTaggedReadOptions<Result> = Readonly<{
  read: (options: Readonly<{ signal: AbortSignal }>) => Promise<Result>;
  devMsg: string;
  isScopeCurrent?: () => boolean;
  onSettled: (read: TaggedRead<Result>) => void;
}>;

function _startTaggedRead<Result>(
  options: StartTaggedReadOptions<Result>,
): () => void {
  const isScopeCurrent =
    options.isScopeCurrent ??
    (() => {
      return true;
    });
  if (!isScopeCurrent()) {
    return () => {};
  }
  const guard = LocationReadScopeGuard.createAbortGuard({ isScopeCurrent });
  options
    .read({ signal: guard.signal })
    .then(
      (result) => {
        if (guard.isCurrent()) {
          options.onSettled({ status: "ready", result });
        }
      },
      (error: unknown) => {
        if (!guard.isCurrent()) {
          return;
        }
        Logger.error(error, { devMsg: options.devMsg });
        options.onSettled({ status: "failed" });
      },
    )
    .finally(guard.stopListening);
  return guard.dispose;
}

/**
 * Runs `read` whenever `key` changes and keeps only the reply to the
 * current key, so a late reply never lands over a newer one. `key` must
 * stand for everything `read` reads; with no key nothing is read. When
 * `isScopeCurrent` is provided, scope changes abort `signal` synchronously
 * and drop stale replies and errors without logging.
 */
export function useTaggedRead<Result>(
  options: Readonly<{
    key: string | undefined;
    read: (options: Readonly<{ signal: AbortSignal }>) => Promise<Result>;
    devMsg: string;
    isScopeCurrent?: () => boolean;
  }>,
): TaggedRead<Result> {
  const { key } = options;
  const [tagged, setTagged] = useState<{
    key: string | undefined;
    read: TaggedRead<Result>;
  }>({ key: undefined, read: { status: "reading" } });
  useEffect(() => {
    if (key === undefined) {
      return;
    }
    return _startTaggedRead({
      read: options.read,
      devMsg: options.devMsg,
      isScopeCurrent: options.isScopeCurrent,
      onSettled: (read) => {
        setTagged({ key, read });
      },
    });
    // `key` stands for everything `read` reads.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [key]);
  return key !== undefined && tagged.key === key
    ? tagged.read
    : { status: "reading" };
}
