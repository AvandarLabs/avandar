import { createServer } from "node:net";

const DEFAULT_SHOWCASE_PORT = 4173;

/** Returns whether the showcase can bind a local port right now. */
async function _isPortAvailable(port) {
  const server = createServer();
  return new Promise((resolve, reject) => {
    server.once("error", (error) => {
      if (error.code === "EADDRINUSE") resolve(false);
      else reject(error);
    });
    server.listen(port, "127.0.0.1", () => {
      server.close((error) => {
        if (error) reject(error);
        else resolve(true);
      });
    });
  });
}

function _hasExplicitPort(arguments_) {
  return arguments_.some((argument) => {
    return argument === "--port" || argument.startsWith("--port=");
  });
}

/** Finds the first free port at or above the showcase default. */
async function _findAvailablePort(isPortAvailable) {
  for (let port = DEFAULT_SHOWCASE_PORT; port <= 65535; port += 1) {
    if (await isPortAvailable(port)) return port;
  }
  throw new Error(
    `No available local port from ${DEFAULT_SHOWCASE_PORT} through 65535.`,
  );
}

/**
 * Keeps an implicit free default silent and confirms only an alternate port.
 */
export async function prepareShowcasePortArguments({
  arguments: arguments_,
  inheritedPort,
  confirmAlternatePort,
  isPortAvailable = _isPortAvailable,
}) {
  if (_hasExplicitPort(arguments_) || inheritedPort) return arguments_;
  const availablePort = await _findAvailablePort(isPortAvailable);
  if (availablePort === DEFAULT_SHOWCASE_PORT) return arguments_;
  const confirmed = await confirmAlternatePort({
    occupiedPort: DEFAULT_SHOWCASE_PORT,
    availablePort,
  });
  if (!confirmed) throw new Error("Cancelled.");
  return [...arguments_, "--port", String(availablePort)];
}
