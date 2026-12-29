/**
 * Unit tests for shared plain-object, UUID, provider batch ID, and ISO-8601
 * timestamp validation helpers used by geocoding job and store parsers.
 */
import {
  GEOCODE_UUID_PATTERN,
  isNonBlankGeocodeText,
  isPlainObject,
  isValidGeocodeBatchId,
  isValidIsoTimestamp,
  makeStrictPlainObjectSchema,
  MAX_GEOCODE_BATCH_ID_LENGTH,
} from "@job-server/jobHandlers/geocodeDataset/geocodeValidationHelpers/geocodeValidationHelpers";
import { describe, expect, it } from "vitest";
import { z } from "zod";

describe("geocodeValidationHelpers", () => {
  describe("isPlainObject", () => {
    it("accepts an empty object literal", () => {
      expect(isPlainObject({})).toBe(true);
    });

    it("accepts a null-prototype object", () => {
      expect(isPlainObject(Object.create(null))).toBe(true);
    });

    it("rejects null", () => {
      expect(isPlainObject(null)).toBe(false);
    });

    it("rejects undefined", () => {
      expect(isPlainObject(undefined)).toBe(false);
    });

    it("rejects an array", () => {
      expect(isPlainObject([])).toBe(false);
    });

    it("rejects a Date instance", () => {
      expect(isPlainObject(new Date())).toBe(false);
    });

    it("rejects a class instance", () => {
      expect(isPlainObject(new Map())).toBe(false);
    });
  });

  describe("makeStrictPlainObjectSchema", () => {
    const schema = makeStrictPlainObjectSchema({ a: z.string() });

    it("accepts a plain object matching the declared shape", () => {
      expect(schema.safeParse({ a: "ok" })).toEqual({
        success: true,
        data: { a: "ok" },
      });
    });

    it("rejects an object with an undeclared extra key", () => {
      expect(schema.safeParse({ a: "ok", extra: 1 }).success).toBe(false);
    });

    it("rejects an object with an own __proto__ key", () => {
      const parsedJson: unknown = JSON.parse('{"a":"ok","__proto__":{}}');
      expect(schema.safeParse(parsedJson).success).toBe(false);
    });

    it("rejects a non-plain object instance even when own keys match", () => {
      const instance: unknown = Object.assign(Object.create({ tag: "box" }), {
        a: "ok",
      });
      expect(schema.safeParse(instance).success).toBe(false);
    });
  });

  describe("isValidIsoTimestamp", () => {
    it("accepts a UTC timestamp with fractional seconds", () => {
      expect(isValidIsoTimestamp("2026-12-29T05:30:00.123456Z")).toBe(true);
    });

    it("accepts a timestamp with a colon-separated offset", () => {
      expect(isValidIsoTimestamp("2026-12-29T05:30:00-05:00")).toBe(true);
    });

    it("accepts a lowercase t separator with a compact offset", () => {
      expect(isValidIsoTimestamp("2026-12-29t05:30:00+0200")).toBe(true);
    });

    it("rejects a timestamp without a timezone designator", () => {
      expect(isValidIsoTimestamp("2026-12-29T05:30:00")).toBe(false);
    });

    it("rejects an impossible calendar date", () => {
      expect(isValidIsoTimestamp("2026-02-30T05:30:00Z")).toBe(false);
    });

    it("rejects a timezone offset whose hour exceeds 23", () => {
      expect(isValidIsoTimestamp("2026-12-29T05:30:00+25:00")).toBe(false);
    });

    it("rejects a timezone offset whose minute exceeds 59", () => {
      expect(isValidIsoTimestamp("2026-12-29T05:30:00+00:60")).toBe(false);
    });
  });

  describe("GEOCODE_UUID_PATTERN", () => {
    it("matches a canonical lowercase UUID", () => {
      expect(
        GEOCODE_UUID_PATTERN.test("550e8400-e29b-41d4-a716-446655440000"),
      ).toBe(true);
    });

    it("matches an uppercase UUID", () => {
      expect(
        GEOCODE_UUID_PATTERN.test("550E8400-E29B-41D4-A716-446655440000"),
      ).toBe(true);
    });

    it("rejects a non-UUID string", () => {
      expect(GEOCODE_UUID_PATTERN.test("not-a-uuid")).toBe(false);
    });
  });

  describe("isValidGeocodeBatchId", () => {
    it.each([
      "x",
      "batch_123",
      "batch+123&part=2",
      "123:opaque",
      "a".repeat(MAX_GEOCODE_BATCH_ID_LENGTH),
    ])("accepts valid opaque provider batch ID %j", (token) => {
      expect(MAX_GEOCODE_BATCH_ID_LENGTH).toBe(256);
      expect(isValidGeocodeBatchId(token)).toBe(true);
    });

    it.each([
      "",
      " ",
      " a",
      "a ",
      "a b",
      "http:x",
      "https://x",
      "ftp:batch-1",
      "file:batch",
      "data:abc",
      "custom+v1:tok",
      "1://foo",
      "batch/1",
      "batch?1",
      "batch#1",
      "batch\\1",
      "batch-perú",
      "a".repeat(257),
    ])("rejects invalid provider batch ID %j", (token) => {
      expect(isValidGeocodeBatchId(token)).toBe(false);
    });

    it.each([null, undefined, 123, {}])(
      "rejects non-string provider batch ID %j",
      (value) => {
        expect(isValidGeocodeBatchId(value)).toBe(false);
      },
    );
  });

  describe("isNonBlankGeocodeText", () => {
    it("treats non-breaking space U+00A0 as non-blank text", () => {
      expect(isNonBlankGeocodeText("\u00A0")).toBe(true);
    });

    it("rejects empty and ASCII whitespace-only strings", () => {
      expect(isNonBlankGeocodeText("")).toBe(false);
      expect(isNonBlankGeocodeText(" \t\r\n\v\f ")).toBe(false);
    });
  });
});
