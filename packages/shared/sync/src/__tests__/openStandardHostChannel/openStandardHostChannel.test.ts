import { EventEmitter } from "node:events";
import { existsSync } from "node:fs";
import { dirname } from "node:path";
import { PassThrough } from "node:stream";
import { setImmediate } from "node:timers/promises";
import { openStandardHostChannel } from "@sync/src/__tests__/openStandardHostChannel/openStandardHostChannel.ts";
import { expect, it, onTestFinished, vi } from "vitest";

function _fixture() {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const child = Object.assign(new EventEmitter(), {
    stdin: new PassThrough(),
    stdout: new PassThrough(),
    stderr: new PassThrough(),
    kill: vi.fn(() => {
      return true;
    }),
    unref: vi.fn(),
  });
  const write = vi.spyOn(child.stdin, "write").mockReturnValue(true);
  const channel = openStandardHostChannel(() => {
    return child;
  });
  const directory = dirname(channel.dbPath);
  onTestFinished(async () => {
    child.emit("close", 0, null);
    vi.useRealTimers();
    await Promise.allSettled([channel.close()]);
  });
  return { child, write, channel, directory };
}

type Failure = {
  name: string;
  trigger: (fixture: ReturnType<typeof _fixture>) => void | Promise<unknown>;
  message: RegExp;
};

const failures: Failure[] = [
  {
    name: "a child process error",
    trigger: ({ child }) => {
      child.emit("error", new Error("spawn failed"));
    },
    message: /spawn failed/,
  },
  {
    name: "an unexpected exit",
    trigger: ({ child }) => {
      child.emit("exit", 1, null);
    },
    message: /exited/,
  },
  {
    name: "an unexpected close",
    trigger: ({ child }) => {
      child.emit("close", 1, null);
    },
    message: /exited/,
  },
  {
    name: "invalid JSON",
    trigger: ({ child }) => {
      child.stdout.write("broken json\n");
    },
    message: /invalid.*reply/i,
  },
  {
    name: "an invalid reply envelope",
    trigger: ({ child }) => {
      child.stdout.write('{"ok":"yes"}\n');
    },
    message: /invalid.*reply/i,
  },
  {
    name: "a missing success value",
    trigger: ({ child }) => {
      child.stdout.write('{"ok":true}\n');
    },
    message: /invalid.*reply/i,
  },
  {
    name: "a broken input pipe",
    trigger: ({ child }) => {
      child.stdin.emit("error", new Error("EPIPE"));
    },
    message: /EPIPE/,
  },
  {
    name: "a broken output pipe",
    trigger: ({ child }) => {
      child.stdout.emit("error", new Error("output failed"));
    },
    message: /output failed/,
  },
  {
    name: "a synchronous write failure",
    trigger: ({ channel, write }) => {
      write.mockImplementationOnce(() => {
        throw new Error("write failed");
      });
      return channel.command({});
    },
    message: /write failed/,
  },
  {
    name: "a write callback failure",
    trigger: ({ channel, write }) => {
      write.mockImplementationOnce((_chunk, _encoding, callback) => {
        callback?.(new Error("write failed"));
        return false;
      });
      return channel.command({});
    },
    message: /write failed/,
  },
  {
    name: "an unanswered request",
    trigger: () => {
      vi.advanceTimersByTime(3_000);
    },
    message: /timed out/,
  },
  {
    name: "explicit shutdown",
    trigger: ({ channel }) => {
      void channel.close();
    },
    message: /closed/,
  },
];

it.each(failures)(
  "rejects queued and future commands after $name",
  async ({ trigger, message }) => {
    const fixture = _fixture();
    const { channel, write } = fixture;
    const failed = vi.fn();
    void channel.command({ id: 1 }).catch(failed);
    void channel.command({ id: 2 }).catch(failed);
    let expected = 3;
    expect(() => {
      const extra = trigger(fixture);
      if (extra) {
        expected += 1;
        void extra.catch(failed);
      }
    }).not.toThrow();
    const sent = write.mock.calls.length;
    void channel.command({ id: 3 }).catch(failed);
    await setImmediate();
    expect(failed).toHaveBeenCalledTimes(expected);
    expect(failed.mock.calls[0]?.[0]).toMatchObject({
      message: expect.stringMatching(message),
    });
    failed.mock.calls.forEach(([error]) => {
      expect(error).toBe(failed.mock.calls[0]?.[0]);
    });
    expect(write).toHaveBeenCalledTimes(sent);
  },
);

it("never sends a new request after an unsolicited reply", async () => {
  const { channel, child, write } = _fixture();
  child.stdout.write('{"ok":true,"value":null}\n');
  await expect(
    Promise.race([channel.command({}), setImmediate("pending")]),
  ).rejects.toThrow(/unexpected.*reply/i);
  expect(write).not.toHaveBeenCalled();
});

it("leaves the next reply for the next serializable request", async () => {
  const { channel, child } = _fixture();
  await expect(channel.command(1n)).rejects.toThrow();
  const accepted = channel.command({});
  child.stdout.write('{"ok":true,"value":12}\n');
  await expect(Promise.race([accepted, setImmediate("pending")])).resolves.toBe(
    12,
  );
});

it("keeps the next FIFO reply after a normal host refusal", async () => {
  const { channel, child } = _fixture();
  const refused = channel.command({});
  const accepted = channel.command({});
  child.stdout.write(
    '{"ok":false,"error":"refused"}\n{"ok":true,"value":12}\n',
  );
  await expect(refused).rejects.toThrow("refused");
  await expect(accepted).resolves.toBe(12);
  expect(vi.getTimerCount()).toBe(0);
});

it("closes once without signaling a child that exits on EOF", async () => {
  const { child, directory, channel } = _fixture();
  const end = vi.spyOn(child.stdin, "end");
  const closing = Promise.all([channel.close(), channel.close()]);
  child.emit("close", 0, null);
  await closing;
  await channel.close();
  expect(end).toHaveBeenCalledTimes(1);
  expect(child.kill).not.toHaveBeenCalled();
  expect(existsSync(directory)).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
  expect(child.listenerCount("error")).toBe(0);
  expect(child.stdin.listenerCount("error")).toBe(0);
  expect(child.stdout.listenerCount("data")).toBe(0);
});

it("retains the first pipe failure when the child subsequently exits", async () => {
  const { child, directory, channel } = _fixture();
  const failure = new Error("EPIPE");
  const pending = channel.command({});
  child.stdin.emit("error", failure);
  child.emit("exit", 1, null);
  vi.advanceTimersByTime(1_000);
  expect(child.kill).not.toHaveBeenCalled();
  child.emit("close", 1, null);
  await expect(pending).rejects.toBe(failure);
  await expect(channel.command({})).rejects.toBe(failure);
  expect(existsSync(directory)).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
  expect(child.stdout.listenerCount("error")).toBe(0);
  expect(child.stderr.listenerCount("error")).toBe(0);
});

it("forces a stalled child to exit before removing its store", async () => {
  const { child, directory, channel } = _fixture();
  const closing = channel.close();
  expect(child.kill).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1_000);
  expect(child.kill).toHaveBeenCalledWith("SIGKILL");
  expect(existsSync(directory)).toBe(true);
  child.emit("close", null, "SIGKILL");
  await closing;
  expect(existsSync(directory)).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
});

it("reports unconfirmed termination without waiting indefinitely", async () => {
  const { child, directory, channel } = _fixture();
  child.kill.mockReturnValue(false);
  const closing = channel.close();
  vi.advanceTimersByTime(2_000);
  await expect(
    Promise.race([closing, setImmediate("pending")]),
  ).rejects.toThrow(/did not close/);
  expect(existsSync(directory)).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
  expect(child.listenerCount("close")).toBe(0);
  expect(child.stdout.listenerCount("data")).toBe(0);
});
