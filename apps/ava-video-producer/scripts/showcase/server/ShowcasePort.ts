import { once } from "node:events";
import { createServer } from "node:http";
import { CliOutput } from "../../runProducerCommand/CliOutput/CliOutput.mjs";
import { ProducerCli } from "../../runProducerCommand/ProducerCli/ProducerCli.mjs";

const DEFAULT_PORT = 4173;
const LAST_PORT = 65535;

/** Where the live showcase listens: `PORT`, or 4173, on this machine only. */
function _getAddress(): { port: number; host: string } {
  return { port: Number(process.env.PORT ?? DEFAULT_PORT), host: "127.0.0.1" };
}

/** Rejects with the error a server would get if it listened there now. */
async function _assertAvailable(): Promise<void> {
  const probe = createServer().listen(_getAddress());
  await once(probe, "listening");
  await new Promise((resolve) => {
    probe.close(resolve);
  });
}

function _reportFailure(error: unknown): void {
  const isTaken =
    error instanceof Error && "code" in error && error.code === "EADDRINUSE";
  if (!isTaken) {
    ProducerCli.failure("showcase", error);
    return;
  }
  const { port } = _getAddress();
  const nextPort = port === LAST_PORT ? DEFAULT_PORT : port + 1;
  CliOutput.error(
    `Port ${port} is already in use.`,
    `Stop the existing server, or run pnpm showcase --port ${nextPort} (equivalent: PORT=${nextPort} pnpm showcase).`,
  );
}

/** The local port the live showcase serves from. */
export const ShowcasePort = {
  /** Where the live showcase listens. */
  getAddress: _getAddress,
  /**
   * Rejects when the showcase could not listen on its port now, so a start
   * that cannot succeed ends before the pages are built.
   */
  assertAvailable: _assertAvailable,
  /** Says why the showcase could not listen, and what to do about it. */
  reportFailure: _reportFailure,
};
