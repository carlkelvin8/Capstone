import { describe, expect, it } from "vitest";
import { decodeKeysetCursor, encodeKeysetCursor } from "../keyset-cursor";

const cursor = {
  sortValue: "2026-12-06",
  id: "11111111-1111-4111-8111-111111111111",
};

describe("keyset cursors", () => {
  it("round-trips sort values and record IDs", () => {
    expect(decodeKeysetCursor(encodeKeysetCursor(cursor))).toEqual(cursor);
    expect(decodeKeysetCursor(undefined)).toBeNull();
  });

  it("rejects malformed or oversized cursors", () => {
    expect(() => decodeKeysetCursor("%%%" )).toThrow("cursor is invalid");
    expect(() => decodeKeysetCursor("x".repeat(257))).toThrow("cursor is invalid");
  });
});
