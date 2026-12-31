import { describe, expect, it } from "vitest";
import { getDesktopAuthorizePath } from "@/lib/auth/getDesktopAuthorizePath/getDesktopAuthorizePath";

describe("getDesktopAuthorizePath", () => {
  it.each([
    [
      "/desktop-authorize?authorization_id=abc123",
      "/desktop-authorize?authorization_id=abc123",
    ],
    ["/desktop-authorize?authorization_id=abc123&next=x", undefined],
    [
      "/desktop-authorize?authorization_id=abc123&authorization_id=def456",
      undefined,
    ],
    ["/desktop-authorize?authorization_id=abc123#part", undefined],
    ["/desktop-authorize?authorization_id=", undefined],
    ["/desktop-authorize?authorization_id=../user", undefined],
    ["/desktop-authorize?authorization_id=%2e%2e%2fuser", undefined],
    ["/desktop-authorize", undefined],
    ["/desktop-authorize/more?authorization_id=abc123", undefined],
    ["/my-workspace?authorization_id=abc123", undefined],
    ["//example.com/desktop-authorize?authorization_id=abc123", undefined],
    ["/\\example.com/desktop-authorize?authorization_id=abc123", undefined],
    ["https://example.com/", undefined],
    [
      "https://example.com/desktop-authorize?authorization_id=abc123",
      undefined,
    ],
    ["", undefined],
    [undefined, undefined],
  ])("reads %s", (redirect, expected) => {
    expect(getDesktopAuthorizePath(redirect)).toBe(expected);
  });
});
