import { describe, expect, it } from "vitest";
import { ChatTurnProgressStore } from "@/components/ChatPanel/ChatTurnProgress/ChatTurnProgressStore";
import { createChatTurnProgressReporter } from "./createChatTurnProgressReporter";
import type { ChatTurnProgressReporter } from "./createChatTurnProgressReporter";

let replyCount = 0;

/** A reporter for a reply of its own, so the tests share no step. */
function _createTurn(): {
  messageId: string;
  reporter: ChatTurnProgressReporter;
  abandon: () => void;
} {
  replyCount += 1;
  const messageId = `reply-${replyCount}`;
  let isAbandoned = false;
  return {
    messageId,
    reporter: createChatTurnProgressReporter({
      messageId,
      isAbandoned: () => {
        return isAbandoned;
      },
    }),
    abandon: () => {
      isAbandoned = true;
    },
  };
}

describe("createChatTurnProgressReporter", () => {
  it("shows the latest reported step of its own reply", () => {
    const first = _createTurn();
    const second = _createTurn();

    first.reporter.report("reading-datasets");
    second.reporter.report("deciding");
    first.reporter.report("getting-results");

    expect(ChatTurnProgressStore.getStep(first.messageId)).toBe(
      "getting-results",
    );
    expect(ChatTurnProgressStore.getStep(second.messageId)).toBe("deciding");
  });

  it("returns to the covered step when the user has decided", () => {
    const { messageId, reporter } = _createTurn();
    reporter.report("checking-values");

    reporter.setWaitingForUser(true);
    expect(ChatTurnProgressStore.getStep(messageId)).toBe("waiting-for-user");

    reporter.setWaitingForUser(false);
    expect(ChatTurnProgressStore.getStep(messageId)).toBe("checking-values");
  });

  it("has no step after a decision that came before any work", () => {
    const { messageId, reporter } = _createTurn();

    reporter.setWaitingForUser(true);
    reporter.setWaitingForUser(false);

    expect(ChatTurnProgressStore.getStep(messageId)).toBeUndefined();
  });

  it("keeps the opening timestamp when a waiting overlay closes before any step", () => {
    const { messageId, reporter } = _createTurn();
    ChatTurnProgressStore.markOpeningShown({ messageId, shownAt: 100 });

    reporter.setWaitingForUser(true);
    reporter.setWaitingForUser(false);

    expect(ChatTurnProgressStore.getStep(messageId)).toBeUndefined();
    expect(ChatTurnProgressStore.getOpeningShownAt(messageId)).toBe(100);

    reporter.finish();
    expect(ChatTurnProgressStore.getStep(messageId)).toBeUndefined();
    expect(ChatTurnProgressStore.getOpeningShownAt(messageId)).toBeUndefined();
  });

  it("keeps the opening timestamp when an offline loading overlay closes before any step", () => {
    const { messageId, reporter } = _createTurn();
    ChatTurnProgressStore.markOpeningShown({ messageId, shownAt: 100 });

    reporter.setLoadingOfflineAssistant(true);
    reporter.setLoadingOfflineAssistant(false);

    expect(ChatTurnProgressStore.getStep(messageId)).toBeUndefined();
    expect(ChatTurnProgressStore.getOpeningShownAt(messageId)).toBe(100);

    reporter.finish();
    expect(ChatTurnProgressStore.getStep(messageId)).toBeUndefined();
    expect(ChatTurnProgressStore.getOpeningShownAt(messageId)).toBeUndefined();
  });

  it("returns to the covered step when the offline model has loaded", () => {
    const { messageId, reporter } = _createTurn();
    reporter.report("deciding");

    reporter.setLoadingOfflineAssistant(true);
    expect(ChatTurnProgressStore.getStep(messageId)).toBe(
      "loading-offline-assistant",
    );

    reporter.setLoadingOfflineAssistant(false);
    expect(ChatTurnProgressStore.getStep(messageId)).toBe("deciding");
  });

  it("ignores a step reported after the user left the turn", () => {
    const { messageId, reporter, abandon } = _createTurn();

    abandon();
    reporter.report("deciding");

    expect(ChatTurnProgressStore.getStep(messageId)).toBeUndefined();
  });

  it("ignores a step reported after the turn finished", () => {
    const { messageId, reporter } = _createTurn();
    reporter.report("deciding");

    reporter.finish();
    reporter.report("getting-results");

    expect(ChatTurnProgressStore.getStep(messageId)).toBeUndefined();
  });

  it("forgets the step of a turn the user left", () => {
    const { messageId, reporter, abandon } = _createTurn();
    reporter.report("deciding");

    abandon();
    reporter.finish();

    expect(ChatTurnProgressStore.getStep(messageId)).toBeUndefined();
  });

  it("clears its step immediately when the turn signal aborts", () => {
    replyCount += 1;
    const messageId = `reply-${replyCount}`;
    const controller = new AbortController();
    const reporter = createChatTurnProgressReporter({
      messageId,
      isAbandoned: () => {
        return controller.signal.aborted;
      },
      signal: controller.signal,
    });

    reporter.report("reading-datasets");
    ChatTurnProgressStore.markOpeningShown({ messageId, shownAt: 250 });
    expect(ChatTurnProgressStore.getStep(messageId)).toBe("reading-datasets");

    controller.abort();

    expect(ChatTurnProgressStore.getStep(messageId)).toBeUndefined();
    expect(ChatTurnProgressStore.getOpeningShownAt(messageId)).toBeUndefined();

    reporter.report("getting-results");
    expect(ChatTurnProgressStore.getStep(messageId)).toBeUndefined();
  });

  it("stops listening for abort after finish so a later abort is a no-op", () => {
    replyCount += 1;
    const messageId = `reply-${replyCount}`;
    const otherMessageId = `reply-${replyCount + 1}`;
    replyCount += 1;
    const controller = new AbortController();
    const reporter = createChatTurnProgressReporter({
      messageId,
      isAbandoned: () => {
        return controller.signal.aborted;
      },
      signal: controller.signal,
    });

    reporter.report("deciding");
    reporter.finish();
    ChatTurnProgressStore.setStep({
      messageId: otherMessageId,
      step: "getting-results",
    });

    controller.abort();

    expect(ChatTurnProgressStore.getStep(messageId)).toBeUndefined();
    expect(ChatTurnProgressStore.getStep(otherMessageId)).toBe(
      "getting-results",
    );
    ChatTurnProgressStore.clearStep(otherMessageId);
  });
});
