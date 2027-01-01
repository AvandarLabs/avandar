/**
 * The session commands of the mock desktop host in `bootstrap.fixtures.ts`.
 * Nobody is signed in until a test sets another answer.
 */

import { SessionContracts } from "$/platform/ipc/contracts/SessionContracts/SessionContracts";

/** Counts and answers the session commands that the window sends. */
export type MockSessionHost = {
  readCount: number;
  signOutCount: number;
  startLoginCount: number;
  /** The sign-ins that the window has asked to cancel, in order. */
  cancelledLoginIds: string[];
  /** Answers `session_snapshot`. */
  onRead: () => Promise<unknown>;
  /** Answers `session_sign_out`. */
  onSignOut: () => Promise<unknown>;
  /** Answers `session_start_login`. */
  onStartLogin: () => Promise<unknown>;
  /** Answers `session_cancel_login`. */
  onCancelLogin: () => Promise<unknown>;
  owns: (command: string) => boolean;
  answer: (options: { command: string; payload: unknown }) => Promise<unknown>;
  reset: () => void;
};

const { snapshot, signOut, startLogin, cancelLogin } = SessionContracts;

const SESSION_COMMANDS: readonly string[] = [
  snapshot.name,
  signOut.name,
  startLogin.name,
  cancelLogin.name,
];

async function _readSignedOut(): Promise<unknown> {
  return { seq: 0, state: "signedOut" };
}

async function _acknowledge(): Promise<unknown> {
  return undefined;
}

async function _answerWithLoginId(): Promise<unknown> {
  return "99999999-9999-4999-8999-999999999999";
}

/** Makes a session host where nobody is signed in. */
export function makeMockSessionHost(): MockSessionHost {
  const answers = {
    onRead: _readSignedOut,
    onSignOut: _acknowledge,
    onStartLogin: _answerWithLoginId,
    onCancelLogin: _acknowledge,
  };
  const host: MockSessionHost = {
    readCount: 0,
    signOutCount: 0,
    startLoginCount: 0,
    cancelledLoginIds: [],
    ...answers,
    owns: (command) => {
      return SESSION_COMMANDS.includes(command);
    },
    answer: async ({ command, payload }) => {
      if (command === snapshot.name) {
        snapshot.parseRequest(payload);
        host.readCount += 1;
        return await host.onRead();
      }
      if (command === startLogin.name) {
        startLogin.parseRequest(payload);
        host.startLoginCount += 1;
        return await host.onStartLogin();
      }
      if (command === cancelLogin.name) {
        host.cancelledLoginIds.push(cancelLogin.parseRequest(payload).id);
        return await host.onCancelLogin();
      }
      signOut.parseRequest(payload);
      host.signOutCount += 1;
      return await host.onSignOut();
    },
    reset: () => {
      host.readCount = 0;
      host.signOutCount = 0;
      host.startLoginCount = 0;
      host.cancelledLoginIds.length = 0;
      Object.assign(host, answers);
    },
  };
  return host;
}
