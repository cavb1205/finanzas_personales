import type { TreasuryCashMovementInput } from "@/lib/schemas";

type LocationType = "bank_account" | "route_cash";

export type TreasuryMovementDeltas = {
  bankAccounts: Map<number, number>;
  routeCash: Map<number, number>;
};

function addDelta(target: Map<number, number>, id: number | null, amount: number) {
  if (!id || amount === 0) return;
  target.set(id, (target.get(id) ?? 0) + amount);
}

function mapFor(deltas: TreasuryMovementDeltas, type: LocationType): Map<number, number> {
  return type === "bank_account" ? deltas.bankAccounts : deltas.routeCash;
}

/** Applies a movement effect (1) or its exact reversal (-1) to the location deltas. */
function applyMovementEffect(
  deltas: TreasuryMovementDeltas,
  movement: TreasuryCashMovementInput,
  direction: 1 | -1
) {
  addDelta(mapFor(deltas, movement.sourceType), movement.sourceId, -movement.amount * direction);
  if (movement.movementType === "transfer" && movement.destinationType && movement.destinationId) {
    addDelta(mapFor(deltas, movement.destinationType), movement.destinationId, movement.amount * direction);
  }
}

/**
 * Computes the single atomic balance adjustment needed to replace a manual
 * movement. The old effect is reversed before the new effect is applied.
 */
export function buildTreasuryMovementDeltas(
  previous: TreasuryCashMovementInput,
  next: TreasuryCashMovementInput
): TreasuryMovementDeltas {
  const deltas: TreasuryMovementDeltas = { bankAccounts: new Map(), routeCash: new Map() };
  applyMovementEffect(deltas, previous, -1);
  applyMovementEffect(deltas, next, 1);
  return deltas;
}
