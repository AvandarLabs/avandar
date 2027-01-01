import { beginIntention } from "@utils/misc/beginIntention/beginIntention.ts";
import { describe, expect, it } from "vitest";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("beginIntention", () => {
  it("gives the save and the record each a UUID that no other has", () => {
    const intentions = [beginIntention(), beginIntention()];
    const ids = intentions.flatMap(({ operationId, recordId }) => {
      return [operationId, recordId];
    });
    ids.forEach((id) => {
      expect(id).toMatch(UUID_PATTERN);
    });
    expect(new Set(ids).size).toBe(4);
  });
});
