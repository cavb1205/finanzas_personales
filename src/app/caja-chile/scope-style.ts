import type { MoneyScope } from "./caja-chile-metrics";

export const scopeLabels: Record<MoneyScope, string> = {
  personal: "Personal",
  work: "Trabajo",
  shared: "Compartido",
};

export const scopeColors: Record<MoneyScope, string> = {
  personal: "bg-sky-500",
  work: "bg-violet-500",
  shared: "bg-amber-500",
};

export const scopeOrder: MoneyScope[] = ["personal", "work", "shared"];
