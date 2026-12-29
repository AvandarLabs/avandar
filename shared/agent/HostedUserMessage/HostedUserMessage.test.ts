import { describe, expect, it } from "vitest";
import { HostedUserMessage } from "$/agent/HostedUserMessage/HostedUserMessage.ts";
import { prop } from "@avandar/utils";

type TestMessage = {
  role: "user" | "assistant" | "system";
  text: string;
  metadata?: { custom?: Record<string, unknown> };
};

function _filter(options: {
  messages: readonly TestMessage[];
  needsConsent?: (text: string) => boolean;
  latestUser?: Parameters<
    typeof HostedUserMessage.filterMessages
  >[0]["latestUser"];
}) {
  return HostedUserMessage.filterMessages({
    messages: options.messages,
    getText: (message) => {
      return message.text;
    },
    needsConsent: options.needsConsent
      ? ({ text }) => {
          return options.needsConsent!(text);
        }
      : undefined,
    latestUser: options.latestUser,
  });
}

describe("HostedUserMessage", () => {
  it("excludes an excluded user turn together with its paired assistant reply", () => {
    const kept = _filter({
      messages: [
        { role: "user", text: "denied" },
        {
          role: "assistant",
          text: "not sent",
          metadata: HostedUserMessage.toExcludedMetadata(),
        },
        { role: "user", text: "clean" },
        { role: "assistant", text: "ok" },
      ],
    });
    expect(
      kept.map(prop("text")),
    ).toEqual(["clean", "ok"]);
  });

  it("pairs against empty assistant messages so a later approval cannot leak onto an earlier turn", () => {
    const kept = _filter({
      messages: [
        { role: "user", text: "biased" },
        { role: "assistant", text: "" },
        { role: "user", text: "biased" },
        {
          role: "assistant",
          text: "approved reply",
          metadata: HostedUserMessage.markDecision(
            { metadata: {} },
            { status: "approved", text: "rewritten" },
          ).metadata,
        },
      ],
      needsConsent: (text) => {
        return text === "biased";
      },
    });
    expect(
      kept.map((entry) => {
        return [entry.index, entry.text];
      }),
    ).toEqual([
      [2, "rewritten"],
      [3, "approved reply"],
    ]);
  });

  it("merges approval metadata without overwriting existing custom metadata", () => {
    const marked = HostedUserMessage.markDecision(
      { metadata: { custom: { hostedText: "<value 1>" } } },
      { status: "approved", text: "safe text" },
    );
    expect(marked.metadata).toEqual({
      custom: {
        hostedText: "<value 1>",
        hostedUserMessage: { status: "approved", text: "safe text" },
      },
    });
  });

  it("merges an excluded decision via markDecision without dropping other custom metadata", () => {
    const marked = HostedUserMessage.markDecision(
      { metadata: { custom: { traceId: "t-1" } } },
      { status: "excluded" },
    );
    expect(marked.metadata).toEqual({
      custom: { traceId: "t-1", hostedUserMessage: { status: "excluded" } },
    });
  });

  it.each([
    "bad",
    { status: "unknown" },
    { status: "approved", text: 42 },
    { status: "approved", text: null },
  ])(
    "excludes consent-required text with malformed stored metadata (%j)",
    (decision) => {
      const metadata = { custom: { hostedUserMessage: decision } };
      expect(HostedUserMessage.getDecision(metadata)).toBeUndefined();
      const kept = _filter({
        messages: [
          { role: "user", text: "biased" },
          {
            role: "assistant",
            text: "legacy reply",
            metadata,
          },
        ],
        needsConsent: () => {
          return true;
        },
      });
      expect(kept).toEqual([]);
    },
  );
});
