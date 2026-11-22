import type { PoolClient } from "pg";
import { getDatabasePool } from "../db";

export const portfolioOperationTypes = ["buy", "sell", "dividend", "fee"] as const;
export const portfolioAssetTypes = ["stock", "etf", "crypto", "fund", "other"] as const;

export type PortfolioOperationType = (typeof portfolioOperationTypes)[number];
export type PortfolioAssetType = (typeof portfolioAssetTypes)[number];

export type PortfolioBroker = {
  id: number;
  name: string;
  isActive: boolean;
};

export type PortfolioAsset = {
  id: number;
  symbol: string;
  marketSymbol: string;
  name: string;
  assetType: PortfolioAssetType;
  isActive: boolean;
};

export type PortfolioOperation = {
  id: number;
  brokerId: number;
  brokerName: string;
  assetId: number;
  assetSymbol: string;
  assetMarketSymbol: string;
  assetName: string;
  assetType: PortfolioAssetType;
  occurredOn: string;
  operationType: PortfolioOperationType;
  quantity: number;
  unitPrice: number | null;
  grossAmount: number;
  feeAmount: number;
  notes: string;
  version: number;
};

export type PortfolioPosition = {
  assetId: number;
  symbol: string;
  marketSymbol: string;
  name: string;
  assetType: PortfolioAssetType;
  quantity: number;
  costBasis: number;
  averagePurchasePrice: number | null;
  totalBought: number;
  totalSold: number;
  realizedGain: number;
  dividends: number;
  fees: number;
};

export type PortfolioSnapshot = {
  brokers: PortfolioBroker[];
  assets: PortfolioAsset[];
  operations: PortfolioOperation[];
  positions: PortfolioPosition[];
  summary: {
    capitalInPositions: number;
    historicalPurchases: number;
    totalSold: number;
    realizedGain: number;
    dividends: number;
    fees: number;
  };
};

export type PortfolioOperationInput = {
  brokerId: number;
  assetId: number;
  occurredOn: string;
  operationType: PortfolioOperationType;
  quantity: number;
  unitPrice: number | null;
  grossAmount: number;
  feeAmount: number;
  notes: string;
};

type BrokerRow = { id: string; name: string; is_active: boolean };
type AssetRow = {
  id: string;
  symbol: string;
  market_symbol: string;
  name: string;
  asset_type: PortfolioAssetType;
  is_active: boolean;
};
type OperationRow = {
  id: string;
  broker_id: string;
  broker_name: string;
  asset_id: string;
  asset_symbol: string;
  asset_market_symbol: string;
  asset_name: string;
  asset_type: PortfolioAssetType;
  occurred_on: string | Date;
  operation_type: PortfolioOperationType;
  quantity: string;
  unit_price: string | null;
  gross_amount: string;
  fee_amount: string;
  notes: string;
  version: number;
};

function dateToIso(value: string | Date): string {
  return value instanceof Date ? value.toISOString().slice(0, 10) : value.slice(0, 10);
}

function toBroker(row: BrokerRow): PortfolioBroker {
  return { id: Number(row.id), name: row.name, isActive: row.is_active };
}

function toAsset(row: AssetRow): PortfolioAsset {
  return {
    id: Number(row.id),
    symbol: row.symbol,
    marketSymbol: row.market_symbol,
    name: row.name,
    assetType: row.asset_type,
    isActive: row.is_active,
  };
}

function toOperation(row: OperationRow): PortfolioOperation {
  return {
    id: Number(row.id),
    brokerId: Number(row.broker_id),
    brokerName: row.broker_name,
    assetId: Number(row.asset_id),
    assetSymbol: row.asset_symbol,
    assetMarketSymbol: row.asset_market_symbol,
    assetName: row.asset_name,
    assetType: row.asset_type,
    occurredOn: dateToIso(row.occurred_on),
    operationType: row.operation_type,
    quantity: Number(row.quantity),
    unitPrice: row.unit_price === null ? null : Number(row.unit_price),
    grossAmount: Number(row.gross_amount),
    feeAmount: Number(row.fee_amount),
    notes: row.notes,
    version: row.version,
  };
}

type Lot = { quantity: number; costBasis: number };
type PositionDraft = PortfolioPosition & { lots: Lot[] };

/** Calculates open cost basis and realized result using FIFO lots. */
export function buildPortfolioPositions(operations: PortfolioOperation[]): PortfolioPosition[] {
  const byAsset = new Map<number, PositionDraft>();
  const chronological = [...operations].sort(
    (left, right) => left.occurredOn.localeCompare(right.occurredOn) || left.id - right.id
  );

  for (const operation of chronological) {
    let position = byAsset.get(operation.assetId);
    if (!position) {
      position = {
        assetId: operation.assetId,
        symbol: operation.assetSymbol,
        marketSymbol: operation.assetMarketSymbol,
        name: operation.assetName,
        assetType: operation.assetType,
        quantity: 0,
        costBasis: 0,
        averagePurchasePrice: null,
        totalBought: 0,
        totalSold: 0,
        realizedGain: 0,
        dividends: 0,
        fees: 0,
        lots: [],
      };
      byAsset.set(operation.assetId, position);
    }

    if (operation.operationType === "buy") {
      const cost = operation.grossAmount + operation.feeAmount;
      position.lots.push({ quantity: operation.quantity, costBasis: cost });
      position.quantity += operation.quantity;
      position.costBasis += cost;
      position.totalBought += cost;
      position.fees += operation.feeAmount;
      continue;
    }

    if (operation.operationType === "sell") {
      let pending = operation.quantity;
      let soldCost = 0;
      while (pending > 0) {
        const lot = position.lots[0];
        if (!lot) throw new Error(`La venta de ${operation.assetSymbol} supera las unidades disponibles`);
        const used = Math.min(pending, lot.quantity);
        const fraction = used / lot.quantity;
        const cost = lot.costBasis * fraction;
        lot.quantity -= used;
        lot.costBasis -= cost;
        pending -= used;
        soldCost += cost;
        if (lot.quantity <= 0.0000000001) position.lots.shift();
      }
      const proceeds = operation.grossAmount - operation.feeAmount;
      position.quantity -= operation.quantity;
      position.costBasis -= soldCost;
      position.totalSold += proceeds;
      position.realizedGain += proceeds - soldCost;
      position.fees += operation.feeAmount;
      continue;
    }

    if (operation.operationType === "dividend") {
      position.dividends += operation.grossAmount - operation.feeAmount;
      position.fees += operation.feeAmount;
      continue;
    }

    position.fees += operation.grossAmount + operation.feeAmount;
  }

  return Array.from(byAsset.values())
    .map((position) => ({
      assetId: position.assetId,
      symbol: position.symbol,
      marketSymbol: position.marketSymbol,
      name: position.name,
      assetType: position.assetType,
      quantity: Number(position.quantity.toFixed(10)),
      costBasis: Number(position.costBasis.toFixed(8)),
      averagePurchasePrice: position.quantity > 0 ? Number((position.costBasis / position.quantity).toFixed(8)) : null,
      totalBought: position.totalBought,
      totalSold: position.totalSold,
      realizedGain: position.realizedGain,
      dividends: position.dividends,
      fees: position.fees,
    }))
    .filter((position) => position.quantity > 0 || position.realizedGain !== 0 || position.dividends !== 0 || position.fees !== 0)
    .sort((left, right) => right.costBasis - left.costBasis || left.symbol.localeCompare(right.symbol));
}

function operationSelect(where = ""): string {
  return `SELECT operation.id, operation.broker_id, broker.name AS broker_name,
                 operation.asset_id, asset.symbol AS asset_symbol,
                 asset.market_symbol AS asset_market_symbol, asset.name AS asset_name,
                 asset.asset_type, operation.occurred_on, operation.operation_type,
                 operation.quantity, operation.unit_price, operation.gross_amount,
                 operation.fee_amount, operation.notes, operation.version
          FROM portfolio_operations AS operation
          INNER JOIN portfolio_brokers AS broker ON broker.id = operation.broker_id
          INNER JOIN portfolio_assets AS asset ON asset.id = operation.asset_id
          ${where}`;
}

export async function getPortfolioSnapshot(): Promise<PortfolioSnapshot> {
  const pool = getDatabasePool();
  const [brokersResult, assetsResult, operationsResult] = await Promise.all([
    pool.query<BrokerRow>("SELECT id, name, is_active FROM portfolio_brokers ORDER BY is_active DESC, name"),
    pool.query<AssetRow>("SELECT id, symbol, market_symbol, name, asset_type, is_active FROM portfolio_assets ORDER BY is_active DESC, symbol"),
    pool.query<OperationRow>(`${operationSelect()} ORDER BY operation.occurred_on DESC, operation.id DESC`),
  ]);
  const operations = operationsResult.rows.map(toOperation);
  const positions = buildPortfolioPositions(operations);
  const summary = operations.reduce(
    (total, operation) => {
      if (operation.operationType === "buy") {
        total.historicalPurchases += operation.grossAmount + operation.feeAmount;
      } else if (operation.operationType === "sell") {
        total.totalSold += operation.grossAmount - operation.feeAmount;
      } else if (operation.operationType === "dividend") {
        total.dividends += operation.grossAmount - operation.feeAmount;
      }
      total.fees += operation.operationType === "fee"
        ? operation.grossAmount + operation.feeAmount
        : operation.feeAmount;
      return total;
    },
    {
      capitalInPositions: positions.reduce((total, position) => total + position.costBasis, 0),
      historicalPurchases: 0,
      totalSold: 0,
      realizedGain: positions.reduce((total, position) => total + position.realizedGain, 0),
      dividends: 0,
      fees: 0,
    }
  );

  return {
    brokers: brokersResult.rows.map(toBroker),
    assets: assetsResult.rows.map(toAsset),
    operations,
    positions,
    summary,
  };
}

export async function createPortfolioBroker(name: string): Promise<PortfolioBroker> {
  const { rows } = await getDatabasePool().query<BrokerRow>(
    `INSERT INTO portfolio_brokers (name) VALUES ($1)
     ON CONFLICT (lower(btrim(name))) WHERE is_active = TRUE
     DO UPDATE SET name = EXCLUDED.name, updated_at = NOW()
     RETURNING id, name, is_active`,
    [name.trim()]
  );
  return toBroker(rows[0]);
}

export async function createPortfolioAsset(input: Omit<PortfolioAsset, "id" | "isActive">): Promise<PortfolioAsset> {
  const { rows } = await getDatabasePool().query<AssetRow>(
    `INSERT INTO portfolio_assets (symbol, market_symbol, name, asset_type)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (symbol) DO UPDATE SET updated_at = NOW()
     RETURNING id, symbol, market_symbol, name, asset_type, is_active`,
    [input.symbol.trim().toUpperCase(), input.marketSymbol.trim().toUpperCase(), input.name.trim(), input.assetType]
  );
  return toAsset(rows[0]);
}

async function operationsForAsset(client: PoolClient, assetId: number): Promise<PortfolioOperation[]> {
  const { rows } = await client.query<OperationRow>(
    `${operationSelect("WHERE operation.asset_id = $1")} ORDER BY operation.occurred_on, operation.id FOR UPDATE`,
    [assetId]
  );
  return rows.map(toOperation);
}

function assertOperationsAreValid(operations: PortfolioOperation[]): void {
  buildPortfolioPositions(operations);
}

export async function createPortfolioOperation(input: PortfolioOperationInput): Promise<PortfolioOperation> {
  const pool = getDatabasePool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT id FROM portfolio_assets WHERE id = $1 FOR UPDATE", [input.assetId]);
    const existing = await operationsForAsset(client, input.assetId);
    const created = await client.query<{ id: string }>(
      `INSERT INTO portfolio_operations
        (broker_id, asset_id, occurred_on, operation_type, quantity, unit_price, gross_amount, fee_amount, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id`,
      [
        input.brokerId, input.assetId, input.occurredOn, input.operationType, input.quantity,
        input.unitPrice, input.grossAmount, input.feeAmount, input.notes,
      ]
    );
    const inserted = await client.query<OperationRow>(
      `${operationSelect("WHERE operation.id = $1")}`,
      [created.rows[0].id]
    );
    const operation = toOperation(inserted.rows[0]);
    assertOperationsAreValid([...existing, operation]);
    await client.query("COMMIT");
    return operation;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export class PortfolioOperationConflictError extends Error {
  constructor(message = "Esta operación cambió en otra sesión. Actualiza la página e inténtalo de nuevo.") {
    super(message);
    this.name = "PortfolioOperationConflictError";
  }
}

async function lockAssets(client: PoolClient, assetIds: number[]): Promise<void> {
  const ids = [...new Set(assetIds)].sort((left, right) => left - right);
  const { rowCount } = await client.query(
    "SELECT id FROM portfolio_assets WHERE id = ANY($1::bigint[]) ORDER BY id FOR UPDATE",
    [ids]
  );
  if (rowCount !== ids.length) throw new Error("El activo seleccionado ya no existe");
}

async function assertAssetOperationsAreValid(client: PoolClient, assetIds: number[]): Promise<void> {
  for (const assetId of [...new Set(assetIds)].sort((left, right) => left - right)) {
    assertOperationsAreValid(await operationsForAsset(client, assetId));
  }
}

export async function updatePortfolioOperation(
  id: number,
  version: number,
  input: PortfolioOperationInput
): Promise<PortfolioOperation> {
  const pool = getDatabasePool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query<{ asset_id: string; version: number }>(
      "SELECT asset_id, version FROM portfolio_operations WHERE id = $1 FOR UPDATE",
      [id]
    );
    if (!existing.rowCount) throw new PortfolioOperationConflictError("La operación ya no existe. Actualiza la página.");
    if (existing.rows[0].version !== version) throw new PortfolioOperationConflictError();

    const affectedAssetIds = [Number(existing.rows[0].asset_id), input.assetId];
    await lockAssets(client, affectedAssetIds);
    const updated = await client.query<{ id: string }>(
      `UPDATE portfolio_operations
       SET broker_id = $1, asset_id = $2, occurred_on = $3, operation_type = $4,
           quantity = $5, unit_price = $6, gross_amount = $7, fee_amount = $8,
           notes = $9, version = version + 1, updated_at = NOW()
       WHERE id = $10 AND version = $11
       RETURNING id`,
      [
        input.brokerId, input.assetId, input.occurredOn, input.operationType, input.quantity,
        input.unitPrice, input.grossAmount, input.feeAmount, input.notes, id, version,
      ]
    );
    if (!updated.rowCount) throw new PortfolioOperationConflictError();
    await assertAssetOperationsAreValid(client, affectedAssetIds);
    const result = await client.query<OperationRow>(operationSelect("WHERE operation.id = $1"), [id]);
    await client.query("COMMIT");
    return toOperation(result.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function deletePortfolioOperation(id: number, version: number): Promise<void> {
  const pool = getDatabasePool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query<{ asset_id: string; version: number }>(
      "SELECT asset_id, version FROM portfolio_operations WHERE id = $1 FOR UPDATE",
      [id]
    );
    if (!existing.rowCount) throw new PortfolioOperationConflictError("La operación ya no existe. Actualiza la página.");
    if (existing.rows[0].version !== version) throw new PortfolioOperationConflictError();

    const assetId = Number(existing.rows[0].asset_id);
    await lockAssets(client, [assetId]);
    const remaining = (await operationsForAsset(client, assetId)).filter((operation) => operation.id !== id);
    assertOperationsAreValid(remaining);
    const deleted = await client.query(
      "DELETE FROM portfolio_operations WHERE id = $1 AND version = $2",
      [id, version]
    );
    if (!deleted.rowCount) throw new PortfolioOperationConflictError();
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
