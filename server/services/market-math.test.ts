import { describe, it, expect } from "vitest";

const PRICE_PREMIUM_FACTOR = 0.01;

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function computeSharePrice(totalScoutLocked: number, totalShares: number): number {
  if (totalShares <= 0 || totalScoutLocked <= 0) return 1;
  return totalScoutLocked / totalShares;
}

function computeBuyPrice(totalScoutLocked: number, totalShares: number): number {
  const basePrice = computeSharePrice(totalScoutLocked, totalShares);
  return round4(basePrice * (1 + PRICE_PREMIUM_FACTOR * Math.sqrt(totalScoutLocked + 1)));
}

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

describe("computeSharePrice", () => {
  it("returns 1 when totalShares <= 0", () => {
    expect(computeSharePrice(100, 0)).toBe(1);
    expect(computeSharePrice(100, -1)).toBe(1);
  });

  it("returns 1 when totalScoutLocked <= 0", () => {
    expect(computeSharePrice(0, 10)).toBe(1);
    expect(computeSharePrice(-5, 10)).toBe(1);
  });

  it("returns 1 when both are zero", () => {
    expect(computeSharePrice(0, 0)).toBe(1);
  });

  it("returns correct ratio for positive values", () => {
    expect(computeSharePrice(100, 50)).toBe(2);
    expect(computeSharePrice(50, 100)).toBe(0.5);
    expect(computeSharePrice(100, 100)).toBe(1);
  });

  it("handles fractional values", () => {
    expect(computeSharePrice(10, 3)).toBeCloseTo(3.3333, 3);
  });
});

describe("computeBuyPrice", () => {
  it("adds premium to base price", () => {
    const base = computeSharePrice(100, 100);
    const buy = computeBuyPrice(100, 100);
    expect(buy).toBeGreaterThan(base);
  });

  it("premium grows with sqrt of totalScoutLocked", () => {
    const buySmall = computeBuyPrice(10, 10);
    const buyLarge = computeBuyPrice(1000, 1000);
    const baseSmall = computeSharePrice(10, 10);
    const baseLarge = computeSharePrice(1000, 1000);
    const premiumSmall = buySmall / baseSmall - 1;
    const premiumLarge = buyLarge / baseLarge - 1;
    expect(premiumLarge).toBeGreaterThan(premiumSmall);
  });

  it("returns rounded result to 4 decimal places", () => {
    const price = computeBuyPrice(7, 3);
    const decimalPlaces = price.toString().split(".")[1]?.length ?? 0;
    expect(decimalPlaces).toBeLessThanOrEqual(4);
  });

  it("handles zero shares (defaults to base price 1)", () => {
    const price = computeBuyPrice(100, 0);
    expect(price).toBeGreaterThanOrEqual(1);
  });

  it("returns base price 1 with premium when no scout locked", () => {
    const price = computeBuyPrice(0, 0);
    expect(price).toBe(round4(1 * (1 + PRICE_PREMIUM_FACTOR * Math.sqrt(1))));
  });
});
