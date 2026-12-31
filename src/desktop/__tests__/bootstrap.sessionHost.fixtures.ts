/**
 * The session commands of the mock desktop host in `bootstrap.fixtures.ts`.
 * Nobody is signed in until a test sets another answer.
 */

import { SessionContracts } from "$/platform/ipc/contracts/SessionContracts/SessionContracts";

/** Counts and answers the session commands that the window sends. */
export type MockSessionHost = {
  readCount: number;
  signOutCount: number;
  /** Answers `session_snapshot`. */
  onRead: () => Promise<unknown>;
  /** Answers `session_sign_out`. */
  onSignOut: () => Promise<unknown>;
  owns: (command: string) => boolean;
  answer: (options: { command: string; payload: unknown }) => Promise<unknown>;
  reset: () => void;
};

async function _readSignedOut(): Promise<unknown> {
  return { seq: 0, state: "signedOut" };
}

async function _acknowledge(): Promise<unknown> {
  return undefined;
}

/** Makes a session host where nobody is signed in. */
export function makeMockSessionHost(): MockSessionHost {
  const { snapshot, signOut } = SessionContracts;
  const host: MockSessionHost = {
    readCount: 0,
    signOutCount: 0,
    onRead: _readSignedOut,
    onSignOut: _acknowledge,
    owns: (command) => {
      return command === snapshot.name || command === signOut.name;
    },
    answer: async ({ command, payload }) => {
      if (command === snapshot.name) {
        snapshot.parseRequest(payload);
        host.readCount += 1;
        return await host.onRead();
      }
      signOut.parseRequest(payload);
      host.signOutCount += 1;
      return await host.onSignOut();
    },
    reset: () => {
      host.readCount = 0;
      host.signOutCount = 0;
    },
  };
  return host;
}
