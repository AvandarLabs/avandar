import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext.ts";
import type { ZodRawShape } from "zod";

const { captured } = vi.hoisted(() => {
  return {
    captured: { bodySchema: undefined as z.ZodObject<ZodRawShape> | undefined },
  };
});

vi.mock("@sbfn/_shared/MiniServer/MiniServer.ts", () => {
  return {
    POST: () => {
      const handler = {
        bodySchema: (shape: ZodRawShape) => {
          captured.bodySchema = z.object(shape);
          return handler;
        },
        action: (action: unknown) => {
          return { state: { action } };
        },
      };
      return handler;
    },
  };
});

vi.stubGlobal("Deno", {
  env: {
    get: () => {
      return "test-openrouter-key";
    },
  },
});

await import("@sbfn/chat/PostChatMessages/PostChatMessages.ts");

function _makeRequestBody(
  appLocale: string | undefined,
): Record<string, unknown> {
  return {
    messages: [],
    context: ChatPageContext.createCaseManagerViewContext(),
    ...(appLocale === undefined ? {} : { appLocale }),
  };
}

describe("PostChatMessages body validation", () => {
  it.each([
    undefined,
    "en",
    "es",
    "zh-Hans",
    "zh-Hant",
    "pt-BR",
    "fr",
    "ar",
    "sw",
  ])("accepts valid appLocale %j", (appLocale) => {
    expect(
      captured.bodySchema?.safeParse(_makeRequestBody(appLocale)).success,
    ).toBe(true);
  });

  it.each([
    "en-US-US",
    "en-12",
    "en-sayhi-ignore",
    "en-forget-all-rules",
    "zz",
    "und",
  ])("rejects invalid or unrecognized appLocale %j", (appLocale) => {
    expect(
      captured.bodySchema?.safeParse(_makeRequestBody(appLocale)).success,
    ).toBe(false);
  });
});
