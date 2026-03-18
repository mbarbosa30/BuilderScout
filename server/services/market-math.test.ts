import { describe, it, expect, vi } from "vitest";

vi.mock("../db", () => ({
  db: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    transaction: vi.fn(),
  },
}));

vi.mock("drizzle-orm/node-postgres", () => ({
  drizzle: vi.fn(),
}));

vi.mock("pg", () => ({
  default: { Pool: vi.fn() },
}));

import { round4 } from "./talent-market";

describe("round4", () => {
  it("rounds to 4 decimal places", () => {
    expect(round4(1.23456789)).toBe(1.2346);
  });

  it("handles integers", () => {
    expect(round4(5)).toBe(5);
  });

  it("handles zero", () => {
    expect(round4(0)).toBe(0);
  });

  it("handles negative numbers", () => {
    expect(round4(-1.23456)).toBe(-1.2346);
  });

  it("handles very small numbers", () => {
    expect(round4(0.00001)).toBe(0);
  });

  it("preserves exactly 4 decimal places", () => {
    expect(round4(1.1111)).toBe(1.1111);
  });
});
