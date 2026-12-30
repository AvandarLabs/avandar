import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { z } from "zod";
import type { ChildProcessWithoutNullStreams } from "node:child_process";
import type { EventEmitter } from "node:events";

/** Child process surface the standard host channel reads and writes. */
export type HostChild = EventEmitter &
  Pick<
    ChildProcessWithoutNullStreams,
    "stdin" | "stdout" | "stderr" | "kill" | "unref"
  >;

type Waiter = {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

type ChannelState = {
  child: HostChild;
  pending: Waiter[];
  timers: Array<ReturnType<typeof setTimeout>>;
  terminalError?: Error;
  exited: boolean;
};

type Stop = (error: Error) => void;

const Reply = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), value: z.unknown() }),
  z.object({ ok: z.literal(false), error: z.string() }),
]);

const EXIT_MESSAGE = "Standard host exited before replying";
const REQUEST_TIMEOUT_MS = 3_000;
const SHUTDOWN_STEP_MS = 500;

function _send<T>(options: {
  state: ChannelState;
  stop: Stop;
  input: unknown;
}): Promise<T> {
  const { state, stop, input } = options;
  return new Promise<unknown>((resolve, reject) => {
    if (state.terminalError) {
      reject(state.terminalError);
      return;
    }
    const payload = JSON.stringify(input);
    if (payload === undefined) {
      reject(new Error("Standard host input must be JSON"));
      return;
    }
    const timer = setTimeout(() => {
      stop(new Error("Standard host request timed out"));
    }, REQUEST_TIMEOUT_MS);
    state.pending.push({ resolve, reject, timer });
    try {
      state.child.stdin.write(`${payload}\n`, "utf8", (error) => {
        if (error) {
          stop(error);
        }
      });
    } catch (error) {
      stop(error instanceof Error ? error : new Error(String(error)));
    }
  }) as Promise<T>;
}

function _receive(options: {
  state: ChannelState;
  stop: Stop;
  line: string;
}): void {
  const { state, stop, line } = options;
  if (state.terminalError) {
    return;
  }
  const waiter = state.pending[0];
  if (!waiter) {
    stop(new Error("Unexpected standard host reply"));
    return;
  }
  let reply: z.infer<typeof Reply>;
  try {
    reply = Reply.parse(JSON.parse(line));
  } catch (cause) {
    stop(new Error("Invalid standard host reply", { cause }));
    return;
  }
  state.pending.shift();
  clearTimeout(waiter.timer);
  if (reply.ok) {
    waiter.resolve(reply.value);
  } else {
    waiter.reject(new Error(reply.error));
  }
}

function _rejectPending(options: { state: ChannelState; error: Error }): void {
  const { state, error } = options;
  state.terminalError ??= error;
  state.pending.splice(0).forEach(({ timer, reject }) => {
    clearTimeout(timer);
    reject(error);
  });
}

function _shutdown(options: {
  state: ChannelState;
  finish: (error: Error) => void;
}): void {
  const { state, finish } = options;
  const signal = (name: NodeJS.Signals) => {
    if (!state.exited) {
      try {
        state.child.kill(name);
      } catch {
        // The close deadline still applies if the child cannot be signaled.
      }
    }
  };

  // EOF lets the host drop its store before we have to send a signal.
  state.timers.push(
    setTimeout(() => {
      signal("SIGTERM");
    }, SHUTDOWN_STEP_MS),
    setTimeout(() => {
      signal("SIGKILL");
    }, 2 * SHUTDOWN_STEP_MS),
    setTimeout(() => {
      state.child.unref();
      finish(new Error("Standard host did not close after termination"));
    }, 3 * SHUTDOWN_STEP_MS),
  );
  try {
    state.child.stdin.end();
  } catch {
    state.child.stdin.destroy();
  }
}

function _listen(options: {
  state: ChannelState;
  stop: Stop;
  onClose: () => void;
}): () => void {
  const { state, stop, onClose } = options;
  const { child } = state;
  /* oxlint-disable-next-line avandar/no-double-assertion --
     Deno types readline Interface without EventEmitter methods */
  const lines = createInterface({
    input: child.stdout,
  }) as unknown as EventEmitter & {
    close: () => void;
  };
  const onLine = (line: string) => {
    _receive({ state, stop, line });
  };
  const onOutputClosed = () => {
    stop(new Error("Standard host output closed before replying"));
  };
  const onExit = () => {
    state.exited = true;
    stop(new Error(EXIT_MESSAGE));
  };

  lines.on("line", onLine);
  lines.on("error", stop);
  lines.on("close", onOutputClosed);
  child.on("error", stop);
  child.on("exit", onExit);
  child.on("close", onClose);
  child.stdin.on("error", stop);
  child.stdout.on("error", stop);
  child.stderr.on("error", stop);
  child.stderr.resume();

  return () => {
    _detach({ child, lines, stop, onLine, onOutputClosed, onExit, onClose });
  };
}

type DetachOptions = {
  child: HostChild;
  lines: EventEmitter & { close: () => void };
  stop: Stop;
  onLine: (line: string) => void;
  onOutputClosed: () => void;
  onExit: () => void;
  onClose: () => void;
};

function _detach(options: DetachOptions): void {
  const { child, lines, stop, onLine, onOutputClosed, onExit, onClose } =
    options;
  child.off("error", stop);
  child.off("exit", onExit);
  child.off("close", onClose);
  lines.off("line", onLine);
  lines.off("error", stop);
  lines.off("close", onOutputClosed);
  lines.close();
  [child.stdin, child.stdout, child.stderr].forEach((stream) => {
    /* oxlint-disable-next-line avandar/no-double-assertion --
       Deno stream unions do not share a callable off method */
    const events = stream as unknown as EventEmitter & {
      destroy: () => void;
    };
    events.off("error", stop);
    events.destroy();
  });
}

function _start(start: () => HostChild): {
  state: ChannelState;
  dbPath: string;
  removeStore: () => void;
} {
  const directory = mkdtempSync(join(tmpdir(), "sync-standard-case-"));
  const removeStore = () => {
    rmSync(directory, { recursive: true, force: true });
  };
  try {
    return {
      state: { child: start(), pending: [], timers: [], exited: false },
      dbPath: join(directory, "store.sqlite"),
      removeStore,
    };
  } catch (error) {
    removeStore();
    throw error;
  }
}

/**
 * Gives `openStandardHost` a temporary store and a FIFO command channel.
 * A lost reply invalidates the stream because replies have no request IDs.
 */
export function openStandardHostChannel(start: () => HostChild): {
  dbPath: string;
  command: <T>(input: unknown) => Promise<T>;
  close: () => Promise<void>;
} {
  const { state, dbPath, removeStore } = _start(start);
  const stopped = Promise.withResolvers<Error | undefined>();
  const finish = (error?: Error) => {
    state.timers.forEach(clearTimeout);
    detach();
    try {
      removeStore();
      stopped.resolve(error);
    } catch (cause) {
      stopped.resolve(
        new Error("Could not remove standard host store", { cause }),
      );
    }
  };
  const stop = (error: Error) => {
    if (!state.terminalError) {
      _rejectPending({ state, error });
      _shutdown({ state, finish });
    }
  };
  const onClose = () => {
    _rejectPending({ state, error: new Error(EXIT_MESSAGE) });
    finish();
  };
  const detach = _listen({ state, stop, onClose });
  return {
    dbPath,
    command: <T>(input: unknown) => {
      return _send<T>({ state, stop, input });
    },
    close: async () => {
      stop(new Error("Standard host closed"));
      const error = await stopped.promise;
      if (error) {
        throw error;
      }
    },
  };
}
