import { createJobHandlerRegistry } from "@job-server/jobHandlers/createJobHandlerRegistry/createJobHandlerRegistry";
import { registerJobHandler } from "@job-server/jobHandlers/registerJobHandler/registerJobHandler";
import { createNoopJobHandler } from "@job-server/testing/createNoopJobHandler";
import { describe, expect, it } from "vitest";

describe("createJobHandlerRegistry", () => {
  it("finds a handler by its job type", () => {
    const registeredHandler = registerJobHandler(createNoopJobHandler());
    const registry = createJobHandlerRegistry([registeredHandler]);

    expect(registry.get("geocode_dataset")).toBe(registeredHandler);
  });

  it("answers undefined for a job type with no handler", () => {
    const registry = createJobHandlerRegistry([]);

    expect(registry.get("geocode_dataset")).toBeUndefined();
  });

  it("refuses two handlers for one job type", () => {
    expect(() => {
      return createJobHandlerRegistry([
        registerJobHandler(createNoopJobHandler()),
        registerJobHandler(createNoopJobHandler()),
      ]);
    }).toThrow('Two job handlers are registered for "geocode_dataset".');
  });
});
