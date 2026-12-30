import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { LicenseFixtures } from "../../../../tests/LicenseFixtures";
import { spawnShowcaseServer } from "../spawnShowcaseServer";

async function _startShowcaseWithOccupiedPort(): Promise<
  Readonly<{
    directory: string;
    occupied: ReturnType<typeof createServer>;
    child: ReturnType<typeof spawnShowcaseServer>;
  }>
> {
  const directory = await mkdtemp(path.join(tmpdir(), "showcase-license-"));
  const keyFile = path.join(directory, ".env.local");
  await writeFile(keyFile, LicenseFixtures.makeFixtureFromDirectory());
  const occupied = createServer();
  occupied.listen(0, "127.0.0.1");
  await once(occupied, "listening");
  const address = occupied.address();
  assert.ok(address && typeof address !== "string");
  const child = spawnShowcaseServer({ port: address.port, keyFile });
  return { directory, occupied, child };
}
/** A local showcase process fixture that encounters an occupied port. */
export const ShowcasePortFixture = {
  /** Starts a fixture process against an occupied loopback port. */
  startWithOccupiedPort: _startShowcaseWithOccupiedPort,
};
