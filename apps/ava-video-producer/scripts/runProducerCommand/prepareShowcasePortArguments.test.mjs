import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:net";
import test from "node:test";
import { prepareCommandInvocation } from "./prepareCommandInvocation.mjs";
import { prepareShowcasePortArguments } from "./prepareShowcasePortArguments.mjs";
import { TerminalSession } from "./TerminalSession.mjs";

test("a bare showcase uses port 4173 without asking for confirmation", async () => {
  let confirmationCount = 0;
  const arguments_ = await prepareShowcasePortArguments({
    arguments: [],
    inheritedPort: undefined,
    isPortAvailable: async () => true,
    confirmAlternatePort: async () => {
      confirmationCount += 1;
      return true;
    },
  });

  assert.deepEqual(arguments_, []);
  assert.equal(confirmationCount, 0);
});

test("an occupied default port asks to use the next free consecutive port", async () => {
  let question;
  const arguments_ = await prepareShowcasePortArguments({
    arguments: [],
    inheritedPort: undefined,
    isPortAvailable: async (port) => port === 4175,
    confirmAlternatePort: async (input) => {
      question = input;
      return true;
    },
  });

  assert.deepEqual(question, {
    occupiedPort: 4173,
    availablePort: 4175,
  });
  assert.deepEqual(arguments_, ["--port", "4175"]);
});

test("an explicit or inherited showcase port is left unchanged", async () => {
  let availabilityCheckCount = 0;
  const isPortAvailable = async () => {
    availabilityCheckCount += 1;
    return false;
  };

  assert.deepEqual(
    await prepareShowcasePortArguments({
      arguments: ["--port", "5000"],
      inheritedPort: undefined,
      isPortAvailable,
      confirmAlternatePort: async () => true,
    }),
    ["--port", "5000"],
  );
  assert.deepEqual(
    await prepareShowcasePortArguments({
      arguments: [],
      inheritedPort: "5001",
      isPortAvailable,
      confirmAlternatePort: async () => true,
    }),
    [],
  );
  assert.equal(availabilityCheckCount, 0);
});

test("declining the alternate port cancels the showcase", async () => {
  await assert.rejects(
    prepareShowcasePortArguments({
      arguments: [],
      inheritedPort: undefined,
      isPortAvailable: async (port) => port === 4174,
      confirmAlternatePort: async () => false,
    }),
    /Cancelled/,
  );
});

test("the showcase prompt explains the collision and proposed port", async () => {
  const inheritedPort = process.env.PORT;
  delete process.env.PORT;
  const occupied = createServer();
  let ownsPort = false;
  occupied.once("error", (error) => {
    if (error.code !== "EADDRINUSE") throw error;
  });
  occupied.listen(4173, "127.0.0.1");
  await Promise.race([
    once(occupied, "listening").then(() => {
      ownsPort = true;
    }),
    once(occupied, "error"),
  ]);
  let output = "";
  let closed = false;
  const originalOpen = TerminalSession.open;
  const originalReadKey = TerminalSession.readKey;
  TerminalSession.open = () => {
    return {
      output: {
        write(value) {
          output += value;
        },
      },
      close() {
        closed = true;
      },
    };
  };
  TerminalSession.readKey = async () => ({ name: "return", text: "" });
  try {
    const invocation = await prepareCommandInvocation({
      commandName: "showcase",
      arguments: [],
    });
    const selectedPort = Number(invocation.environment.PORT);
    assert.ok(selectedPort > 4173);
    assert.match(
      output,
      new RegExp(
        `Port 4173 already has a process running\\. Run the showcase on port ${selectedPort}\\?`,
      ),
    );
    assert.equal(closed, true);
    TerminalSession.open = () => undefined;
    await assert.rejects(
      prepareCommandInvocation({ commandName: "showcase", arguments: [] }),
      /Port 4173 already has a process running\. Run pnpm showcase --port \d+\./,
    );
  } finally {
    if (inheritedPort === undefined) delete process.env.PORT;
    else process.env.PORT = inheritedPort;
    TerminalSession.open = originalOpen;
    TerminalSession.readKey = originalReadKey;
    if (ownsPort)
      await new Promise((resolve) => {
        occupied.close(resolve);
      });
  }
});
