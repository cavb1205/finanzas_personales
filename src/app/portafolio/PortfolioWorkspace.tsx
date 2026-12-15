"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { toast } from "sonner";
import { FiEdit2, FiTrash2 } from "react-icons/fi";
import { formatUSD, formatPercent } from "@/lib/format";
import { portfolioOperationMutationSchema, type PortfolioOperationMutation } from "@/lib/schemas";
import type { PortfolioOperation, PortfolioSnapshot } from "@/lib/finance/portfolio";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import PortfolioOverview from "./PortfolioOverview";

const PortfolioInsights = dynamic(() => import("./PortfolioInsights"), {
  ssr: false,
  loading: () => <div className="h-72 animate-pulse rounded-2xl border bg-muted/30" />,
});

type PriceState = { prices: Record<string, number>; fetchedAt: string | null };

function today(): string { return new Date().toISOString().slice(0, 10); }
function displayQuantity(value: number): string { return value % 1 === 0 ? value.toLocaleString("es-CL") : value.toFixed(8).replace(/0+$/, ""); }
function formatOperationMoney(value: number): string { return new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 8 }).format(value); }
function quoteTime(value: string | null): string { return value ? new Intl.DateTimeFormat("es-CL", { hour: "2-digit", minute: "2-digit" }).format(new Date(value)) : "—"; }
function operationLabel(type: PortfolioOperation["operationType"]): string { return type === "buy" ? "Compra" : type === "sell" ? "Venta" : type === "dividend" ? "Dividendo" : "Comisión"; }
function isUnitOperation(type: PortfolioOperation["operationType"]): boolean { return type === "buy" || type === "sell"; }

export default function PortfolioWorkspace({ snapshot }: { snapshot: PortfolioSnapshot }) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [editingOperation, setEditingOperation] = useState<PortfolioOperation | null>(null);
  const [deletingOperation, setDeletingOperation] = useState<PortfolioOperation | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [visibleOperations, setVisibleOperations] = useState(20);
  const [prices, setPrices] = useState<PriceState>({ prices: {}, fetchedAt: null });
  const [loadingPrices, setLoadingPrices] = useState(() => Boolean(snapshot.positions.map((position) => position.marketSymbol).join(",")));
  const [operationsKey, setOperationsKey] = useState(snapshot.operations.length);
  const symbols = useMemo(() => snapshot.positions.map((position) => position.marketSymbol).join(","), [snapshot.positions]);

  const loadPrices = useCallback(async () => {
    if (!symbols) { setLoadingPrices(false); return; }
    setLoadingPrices(true);
    try {
      const response = await fetch(`/api/portfolio/prices?symbols=${encodeURIComponent(symbols)}`);
      const payload = await response.json();
      if (response.ok) setPrices({ prices: payload.prices ?? {}, fetchedAt: payload.fetchedAt ?? null });
    } finally { setLoadingPrices(false); }
  }, [symbols]);

  useEffect(() => {
    let active = true;
    if (!symbols) return;
    fetch(`/api/portfolio/prices?symbols=${encodeURIComponent(symbols)}`)
      .then(async (response) => ({ ok: response.ok, payload: await response.json() }))
      .then(({ ok, payload }) => { if (active && ok) setPrices({ prices: payload.prices ?? {}, fetchedAt: payload.fetchedAt ?? null }); })
      .catch(() => null)
      .finally(() => { if (active) setLoadingPrices(false); });
    return () => { active = false; };
  }, [symbols]);

  // Al cambiar la cantidad de operaciones se reinicia la paginación (ajuste durante el render).
  if (operationsKey !== snapshot.operations.length) {
    setOperationsKey(snapshot.operations.length);
    setVisibleOperations(20);
  }

  const valuation = snapshot.positions.reduce((total, position) => {
    const price = prices.prices[position.marketSymbol];
    if (price === undefined) return { ...total, unquotedCostBasis: total.unquotedCostBasis + position.costBasis };
    return { marketValue: total.marketValue + price * position.quantity, quotedCostBasis: total.quotedCostBasis + position.costBasis, quotedPositions: total.quotedPositions + 1, unquotedCostBasis: total.unquotedCostBasis };
  }, { marketValue: 0, quotedCostBasis: 0, unquotedCostBasis: 0, quotedPositions: 0 });
  const openResult = valuation.marketValue - valuation.quotedCostBasis;
  const openResultPercent = valuation.quotedCostBasis > 0 ? (openResult / valuation.quotedCostBasis) * 100 : null;
  const isProfit = openResult >= 0;
  const biggestPosition = snapshot.positions.reduce<{ symbol: string; value: number } | null>((current, position) => {
    const price = prices.prices[position.marketSymbol];
    const value = price === undefined ? 0 : price * position.quantity;
    return value > (current?.value ?? 0) ? { symbol: position.symbol, value } : current;
  }, null);
  const allocation = snapshot.positions.flatMap((position) => {
    const price = prices.prices[position.marketSymbol];
    return price === undefined ? [] : [{ symbol: position.symbol, value: price * position.quantity }];
  });
  const capitalFlow = useMemo(() => {
    const monthly = new Map<string, number>();
    for (const operation of snapshot.operations) {
      const sign = operation.operationType === "buy" || operation.operationType === "fee" ? 1 : -1;
      const amount = operation.operationType === "fee" ? operation.grossAmount + operation.feeAmount : operation.grossAmount + (operation.operationType === "buy" ? operation.feeAmount : -operation.feeAmount);
      const month = operation.occurredOn.slice(0, 7);
      monthly.set(month, (monthly.get(month) ?? 0) + sign * amount);
    }
    const flow: { month: string; netAmount: number; accumulated: number }[] = [];
    let accumulated = 0;
    for (const [month, netAmount] of Array.from(monthly.entries()).sort(([left], [right]) => left.localeCompare(right))) {
      accumulated += netAmount;
      flow.push({ month, netAmount, accumulated });
    }
    return flow.slice(-12);
  }, [snapshot.operations]);
  const operations = snapshot.operations.slice(0, visibleOperations);

  async function deleteOperation() {
    if (!deletingOperation) return;
    setDeleting(true);
    try {
      const response = await fetch("/api/portfolio/operations", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: deletingOperation.id, version: deletingOperation.version }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) { toast.error(body?.error ?? "No se pudo eliminar la operación"); return; }
      toast.success("Operación eliminada");
      setDeletingOperation(null);
      router.refresh();
    } finally { setDeleting(false); }
  }

  return (
    <div className="space-y-6">
      <PortfolioOverview
        snapshot={snapshot}
        valuation={valuation}
        openResult={openResult}
        openResultPercent={openResultPercent}
        isProfit={isProfit}
        biggestPosition={biggestPosition}
        loadingPrices={loadingPrices}
        quoteTime={quoteTime(prices.fetchedAt)}
        onRefresh={() => void loadPrices()}
        onCreate={() => setCreateOpen(true)}
      />

      <PortfolioInsights allocation={allocation} capitalFlow={capitalFlow} />

      <section className="space-y-3">
        <div><h2 className="text-lg font-semibold">Posiciones abiertas</h2><p className="text-sm text-muted-foreground">Resumen por activo. Las unidades aquí son el total actual, no una compra individual.</p></div>
        {snapshot.positions.length === 0 ? <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">No hay posiciones abiertas todavía.</p> : <div className="grid gap-3 sm:grid-cols-2">{snapshot.positions.map((position) => {
          const price = prices.prices[position.marketSymbol];
          const value = price === undefined ? null : price * position.quantity;
          const result = value === null ? null : value - position.costBasis;
          const weight = valuation.marketValue > 0 && value !== null ? (value / valuation.marketValue) * 100 : null;
          return <article key={position.assetId} className="rounded-2xl border bg-card p-4 shadow-sm"><div className="flex items-start justify-between gap-3"><div><h3 className="font-semibold">{position.symbol}</h3><p className="text-xs text-muted-foreground">{position.name} · {position.assetType}</p></div>{result !== null && <span className={cn("text-sm font-semibold", result >= 0 ? "text-emerald-500" : "text-rose-500")}>{result >= 0 ? "+" : ""}{formatPercent((result / position.costBasis) * 100)}</span>}</div><div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm"><Detail label="Valor actual" value={value === null ? "Sin cotización" : formatUSD(value)} /><Detail label="Costo abierto" value={formatUSD(position.costBasis)} /><Detail label="Promedio compra" value={position.averagePurchasePrice === null ? "—" : formatUSD(position.averagePurchasePrice)} /><Detail label="Unidades actuales" value={displayQuantity(position.quantity)} /><Detail label="Peso" value={weight === null ? "—" : `${weight.toFixed(1)}%`} /></div><div className="mt-3 border-t pt-3 text-xs text-muted-foreground">{price === undefined ? "Sin cotización: esta posición no afecta el valor cotizado." : `Precio actual ${formatUSD(price)} · ${position.marketSymbol}`}</div></article>;
        })}</div>}
      </section>

      <section className="space-y-3">
        <div><h2 className="text-lg font-semibold">Historial de operaciones</h2><p className="text-sm text-muted-foreground">Cada compra es un lote: aquí ves sus unidades, precio y costo. Eliminar o editar recalcula la posición con FIFO.</p></div>
        {snapshot.operations.length === 0 ? <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">Registra la primera operación para comenzar el historial.</p> : <>
          <div className="space-y-2 md:hidden">{operations.map((operation) => <OperationCard key={operation.id} operation={operation} onEdit={setEditingOperation} onDelete={setDeletingOperation} />)}</div>
          <div className="hidden overflow-x-auto rounded-xl border md:block"><table className="w-full min-w-[860px] text-sm"><thead className="bg-muted/50 text-left text-xs text-muted-foreground"><tr><th className="p-3">Fecha</th><th className="p-3">Tipo</th><th className="p-3">Activo</th><th className="p-3 text-right">Unidades</th><th className="p-3 text-right">Precio unit.</th><th className="p-3 text-right">Monto</th><th className="p-3">Broker</th><th className="p-3"><span className="sr-only">Acciones</span></th></tr></thead><tbody>{operations.map((operation) => <tr key={operation.id} className="border-t"><td className="p-3 tabular-nums">{operation.occurredOn}</td><td className="p-3">{operationLabel(operation.operationType)}</td><td className="p-3 font-medium">{operation.assetSymbol}</td><td className="p-3 text-right tabular-nums">{isUnitOperation(operation.operationType) ? displayQuantity(operation.quantity) : "—"}</td><td className="p-3 text-right font-mono">{operation.unitPrice === null ? "—" : formatOperationMoney(operation.unitPrice)}</td><td className="p-3 text-right font-mono">{formatOperationMoney(operation.grossAmount)}{operation.feeAmount > 0 && <span className="block text-xs text-muted-foreground">com. {formatOperationMoney(operation.feeAmount)}</span>}</td><td className="p-3">{operation.brokerName}</td><td className="p-2"><OperationActions operation={operation} onEdit={setEditingOperation} onDelete={setDeletingOperation} /></td></tr>)}</tbody></table></div>
          {visibleOperations < snapshot.operations.length && <Button type="button" variant="outline" className="w-full min-h-11" onClick={() => setVisibleOperations((current) => current + 20)}>Mostrar 20 operaciones más</Button>}
          <p className="text-center text-xs text-muted-foreground">Mostrando {operations.length} de {snapshot.operations.length} operaciones</p>
        </>}
      </section>

      <OperationDialog open={createOpen} onOpenChange={setCreateOpen} snapshot={snapshot} onSaved={() => router.refresh()} />
      <OperationDialog open={editingOperation !== null} onOpenChange={(open) => !open && setEditingOperation(null)} snapshot={snapshot} operation={editingOperation ?? undefined} onSaved={() => { setEditingOperation(null); router.refresh(); }} />
      <DeleteOperationDialog operation={deletingOperation} onOpenChange={(open) => !open && setDeletingOperation(null)} onConfirm={deleteOperation} deleting={deleting} />
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) { return <div><p className="text-xs text-muted-foreground">{label}</p><p className="mt-0.5 font-medium">{value}</p></div>; }

function OperationActions({ operation, onEdit, onDelete }: { operation: PortfolioOperation; onEdit: (operation: PortfolioOperation) => void; onDelete: (operation: PortfolioOperation) => void }) { return <div className="flex justify-end gap-1"><Button type="button" variant="ghost" size="icon" className="min-h-11 min-w-11" aria-label={`Editar ${operationLabel(operation.operationType)} de ${operation.assetSymbol}`} onClick={() => onEdit(operation)}><FiEdit2 /></Button><Button type="button" variant="ghost" size="icon" className="min-h-11 min-w-11 text-destructive hover:text-destructive" aria-label={`Eliminar ${operationLabel(operation.operationType)} de ${operation.assetSymbol}`} onClick={() => onDelete(operation)}><FiTrash2 /></Button></div>; }

function OperationCard({ operation, onEdit, onDelete }: { operation: PortfolioOperation; onEdit: (operation: PortfolioOperation) => void; onDelete: (operation: PortfolioOperation) => void }) { return <article className="rounded-2xl border bg-card p-4 shadow-sm"><div className="flex items-start justify-between gap-3"><div><p className="font-semibold">{operation.assetSymbol} · {operationLabel(operation.operationType)}</p><p className="mt-0.5 text-xs text-muted-foreground">{operation.occurredOn} · {operation.brokerName}</p></div><OperationActions operation={operation} onEdit={onEdit} onDelete={onDelete} /></div><div className="mt-4 grid grid-cols-2 gap-3 text-sm"><Detail label="Monto" value={formatOperationMoney(operation.grossAmount)} /><Detail label="Comisión" value={formatOperationMoney(operation.feeAmount)} />{isUnitOperation(operation.operationType) && <><Detail label="Unidades" value={displayQuantity(operation.quantity)} /><Detail label="Precio unitario" value={operation.unitPrice === null ? "—" : formatOperationMoney(operation.unitPrice)} /></>}</div>{operation.notes && <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">{operation.notes}</p>}</article>; }

function DeleteOperationDialog({ operation, onOpenChange, onConfirm, deleting }: { operation: PortfolioOperation | null; onOpenChange: (open: boolean) => void; onConfirm: () => void; deleting: boolean }) { return <Dialog open={operation !== null} onOpenChange={onOpenChange}><DialogContent><DialogHeader><DialogTitle>¿Eliminar operación?</DialogTitle><DialogDescription>Vas a eliminar la {operation ? operationLabel(operation.operationType).toLowerCase() : "operación"} de {operation?.assetSymbol}. Esta acción no se puede deshacer.</DialogDescription></DialogHeader><p className="rounded-lg bg-muted p-3 text-sm">La cartera se recalculará. Si esta operación es necesaria para una venta posterior, se detendrá el proceso para proteger tus datos.</p><DialogFooter><Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={deleting}>Cancelar</Button><Button type="button" variant="destructive" onClick={onConfirm} disabled={deleting}>{deleting ? "Eliminando…" : "Sí, eliminar"}</Button></DialogFooter></DialogContent></Dialog>; }

function newOperationValues(snapshot: PortfolioSnapshot): PortfolioOperationMutation { return { occurredOn: today(), operationType: "buy", quantity: 0, unitPrice: null, grossAmount: 0, feeAmount: 0, notes: "", brokerId: snapshot.brokers.find((broker) => broker.isActive)?.id, assetId: snapshot.assets.find((asset) => asset.isActive)?.id }; }
function editOperationValues(operation: PortfolioOperation): PortfolioOperationMutation { return { occurredOn: operation.occurredOn, operationType: operation.operationType, quantity: operation.quantity, unitPrice: operation.unitPrice, grossAmount: operation.grossAmount, feeAmount: operation.feeAmount, notes: operation.notes, brokerId: operation.brokerId, assetId: operation.assetId }; }

function OperationDialog({ open, onOpenChange, snapshot, operation, onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; snapshot: PortfolioSnapshot; operation?: PortfolioOperation; onSaved: () => void }) {
  const editing = Boolean(operation);
  const { register, handleSubmit, setValue, control, reset, unregister, formState: { errors, isSubmitting } } = useForm<PortfolioOperationMutation>({ resolver: zodResolver(portfolioOperationMutationSchema) as Resolver<PortfolioOperationMutation>, defaultValues: newOperationValues(snapshot), mode: "onSubmit", reValidateMode: "onBlur", shouldUnregister: false });
  const type = useWatch({ control, name: "operationType", defaultValue: "buy" });
  const assetId = useWatch({ control, name: "assetId" });
  const brokerId = useWatch({ control, name: "brokerId" });
  useEffect(() => { if (open) reset(operation ? editOperationValues(operation) : newOperationValues(snapshot)); }, [open, operation, reset, snapshot]);
  const needsUnits = type === "buy" || type === "sell";
  async function submit(data: PortfolioOperationMutation) {
    const cleaned = { ...data, newBrokerName: data.brokerId ? undefined : data.newBrokerName, newAsset: data.assetId ? undefined : data.newAsset };
    const requestBody = editing && operation ? { ...cleaned, id: operation.id, version: operation.version } : cleaned;
    try {
    const response = await fetch("/api/portfolio/operations", { method: editing ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(requestBody) });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) { toast.error(body?.error ?? `No se pudo ${editing ? "actualizar" : "registrar"}`); return; }
    toast.success(editing ? "Operación actualizada" : "Operación registrada");
    onOpenChange(false);
    onSaved();
    } catch { toast.error("No se pudo confirmar el guardado. Actualiza el historial antes de volver a intentarlo para evitar duplicados."); }
  }
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[calc(100svh-1rem)] overflow-y-auto sm:max-w-lg"><DialogHeader><DialogTitle>{editing ? "Editar operación" : "Registrar operación"}</DialogTitle><DialogDescription>{editing ? "La cartera se recalculará al guardar. No se aceptará un cambio que deje una venta sin unidades disponibles." : "Portafolio opera en USD y no mueve el dinero de Caja Chile ni Cuadre de Caja."}</DialogDescription></DialogHeader><form id={editing ? "portfolio-operation-edit" : "portfolio-operation"} onSubmit={handleSubmit(submit)} className="space-y-4"><div className="grid grid-cols-2 gap-2">{(["buy", "sell", "dividend", "fee"] as const).map((value) => <Button key={value} type="button" variant={type === value ? "default" : "outline"} className="min-h-11" onClick={() => { setValue("operationType", value); if (value === "dividend" || value === "fee") { setValue("quantity", 0); setValue("unitPrice", null); } }}>{operationLabel(value)}</Button>)}</div><Field label="Fecha"><Input type="date" {...register("occurredOn")} /></Field><Field label="Broker"><select className="h-11 w-full rounded-md border bg-background px-3" value={brokerId ?? "new"} onChange={(event) => { if (event.target.value !== "new") unregister("newBrokerName"); setValue("brokerId", event.target.value === "new" ? undefined : Number(event.target.value)); }}><option value="new">Crear broker…</option>{snapshot.brokers.map((broker) => <option key={broker.id} value={broker.id}>{broker.name}{broker.isActive ? "" : " (inactivo)"}</option>)}</select>{!brokerId && <Input className="mt-2" placeholder="Nombre del broker" {...register("newBrokerName")} />}</Field><Field label="Activo"><select className="h-11 w-full rounded-md border bg-background px-3" value={assetId ?? "new"} onChange={(event) => { if (event.target.value !== "new") unregister("newAsset"); setValue("assetId", event.target.value === "new" ? undefined : Number(event.target.value)); }}><option value="new">Crear activo…</option>{snapshot.assets.map((asset) => <option key={asset.id} value={asset.id}>{asset.symbol} · {asset.name}{asset.isActive ? "" : " (inactivo)"}</option>)}</select>{!assetId && <div className="mt-2 grid grid-cols-2 gap-2"><Input placeholder="Símbolo" {...register("newAsset.symbol")} /><Input placeholder="Símbolo Yahoo" {...register("newAsset.marketSymbol")} /><Input className="col-span-2" placeholder="Nombre del activo" {...register("newAsset.name")} /><select className="col-span-2 h-11 rounded-md border bg-background px-3" {...register("newAsset.assetType")}><option value="stock">Acción</option><option value="etf">ETF</option><option value="crypto">Cripto</option><option value="fund">Fondo</option><option value="other">Otro</option></select></div>}</Field>{needsUnits && <div className="grid grid-cols-2 gap-3"><Field label="Unidades"><Input type="number" step="any" inputMode="decimal" {...register("quantity", { valueAsNumber: true })} /></Field><Field label="Precio unitario"><Input type="number" step="any" inputMode="decimal" {...register("unitPrice", { setValueAs: (value) => value === "" ? null : Number(value) })} /></Field></div>}<div className="grid grid-cols-2 gap-3"><Field label={type === "dividend" ? "Dividendo bruto" : type === "fee" ? "Comisión" : "Monto bruto"}><Input type="number" step="any" inputMode="decimal" {...register("grossAmount", { valueAsNumber: true })} /></Field><Field label="Comisión adicional"><Input type="number" step="any" inputMode="decimal" {...register("feeAmount", { valueAsNumber: true })} /></Field></div><Field label="Nota (opcional)"><Input {...register("notes")} /></Field>{Object.values(errors).length > 0 && <p role="alert" className="text-sm text-destructive">{Object.values(errors).map((error) => error?.message).filter(Boolean).join(" · ") || "Revisa el activo y el broker de la operación."}</p>}<p className="text-xs text-muted-foreground">Usa punto decimal y no incluyas separadores de miles: precio 85168, unidades 0.003028, monto 257.888704. El monto bruto no incluye la comisión adicional.</p></form><DialogFooter><Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={isSubmitting}>Cancelar</Button><Button type="submit" form={editing ? "portfolio-operation-edit" : "portfolio-operation"} disabled={isSubmitting}>{isSubmitting ? "Guardando…" : editing ? "Guardar cambios" : "Guardar operación"}</Button></DialogFooter></DialogContent></Dialog>;
}
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="block space-y-1"><span className="text-sm font-medium">{label}</span>{children}</label>; }
