import { describe, expect, it } from "vitest";
import { scaleMyMoneySystemCash } from "./my-money-scale";

describe("my-money Caja Sistema scale", () => {
  it("keeps routes reported in CLP unchanged", () => {
    expect(scaleMyMoneySystemCash(2_086_156, 1)).toBe(2_086_156);
  });

  it("converts routes reported in thousands of CLP", () => {
    expect(scaleMyMoneySystemCash(852, 1000)).toBe(852_000);
  });

  it("converts decimal thousands to whole CLP", () => {
    expect(scaleMyMoneySystemCash(852.06, 1000)).toBe(852_060);
  });
});
