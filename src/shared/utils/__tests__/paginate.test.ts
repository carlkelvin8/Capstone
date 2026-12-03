import { describe, expect, it } from "vitest";
import { buildPageWindow, paginate, parsePageParam } from "../paginate";

const items = Array.from({ length: 25 }, (_, i) => i + 1);

describe("paginate", () => {
  it("returns up to 10 items per page by default", () => {
    const first = paginate(items, 1);
    expect(first.items).toHaveLength(10);
    expect(first.totalPages).toBe(3);
    expect(first.from).toBe(1);
    expect(first.to).toBe(10);

    const last = paginate(items, 3);
    expect(last.items).toEqual([21, 22, 23, 24, 25]);
    expect(last.from).toBe(21);
    expect(last.to).toBe(25);
  });

  it("clamps out-of-range pages and handles empty lists", () => {
    expect(paginate(items, 99).page).toBe(3);
    expect(paginate(items, 0).page).toBe(1);
    const empty = paginate([], 4);
    expect(empty.items).toEqual([]);
    expect(empty.totalPages).toBe(1);
    expect(empty.from).toBe(0);
    expect(empty.to).toBe(0);
  });

  it("parses page query params safely", () => {
    expect(parsePageParam(undefined)).toBe(1);
    expect(parsePageParam("3")).toBe(3);
    expect(parsePageParam(["2", "5"])).toBe(2);
    expect(parsePageParam("-4")).toBe(1);
    expect(parsePageParam("abc")).toBe(1);
  });

  it("builds a compact page window with ellipses", () => {
    expect(buildPageWindow(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(buildPageWindow(5, 12)).toEqual([1, null, 4, 5, 6, null, 12]);
    expect(buildPageWindow(1, 12)).toEqual([1, 2, null, 12]);
  });
});
