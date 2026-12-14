import { describe, expect, it } from "vitest";
import { fetchAll } from "./fetch-all";

function source(total: number, cap: number) {
  const calls: [number, number][] = [];
  const page = async (from: number, to: number) => {
    calls.push([from, to]);
    const end = Math.min(to + 1, from + cap, total);
    return { data: Array.from({ length: Math.max(0, end - from) }, (_, i) => from + i), error: null };
  };
  return { page, calls };
}

describe("fetchAll", () => {
  it("reads past the per-response cap", async () => {
    const { page } = source(2350, 1000);
    const rows = await fetchAll(page);
    expect(rows).toHaveLength(2350);
    expect(rows[2349]).toBe(2349);
  });

  it("works when the server cap is lower than the page size", async () => {
    const { page } = source(1200, 500);
    expect(await fetchAll(page)).toHaveLength(1200);
  });

  it("stops without an extra request when the expected count is reached", async () => {
    const { page, calls } = source(50, 1000);
    expect(await fetchAll(page, 50)).toHaveLength(50);
    expect(calls).toHaveLength(1);
  });

  it("throws on errors", async () => {
    await expect(fetchAll(async () => ({ data: null, error: { message: "boom" } }))).rejects.toThrow("boom");
  });
});
