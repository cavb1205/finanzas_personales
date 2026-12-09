import {
  FiActivity,
  FiArrowDownRight,
  FiArrowUpRight,
  FiCreditCard,
  FiGlobe,
  FiInfo,
  FiPocket,
  FiTrendingUp,
} from "react-icons/fi";
import { cashLedgerRepository } from "@/lib/finance";
import { getCajaColombiaCategories } from "@/lib/finance/caja-colombia-categories";
import type { CashTransaction, ColombiaCashLedger } from "@/lib/finance/types";
import { formatCOP } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import CajaColombiaCharts from "./CajaColombiaCharts";
import CajaColombiaGrud from "./CajaColombiaGrud";
import CajaColombiaQuickAction from "./CajaColombiaQuickAction";
import CajaColombiaCategoriesManager from "./CajaColombiaCategoriesManager";
import RankingSection from "@/app/caja-chile/RankingSection";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const dynamic = "force-dynamic";

function datePartsInBogota(): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  return {
    year: Number(parts.find((part) => part.type === "year")?.value ?? 0),
    month: Number(parts.find((part) => part.type === "month")?.value ?? 0),
    day: Number(parts.find((part) => part.type === "day")?.value ?? 0),
  };
}

function todayKey(): string {
  const { year, month, day } = datePartsInBogota();
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function transactionIsoDate(value: string): string | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const parts = value.split(/[/-]/).map(Number);
  if (parts.length === 3) {
    const [first, second, third] = parts;
    if (!first || !second || !third) return null;
    return first > 31
      ? `${first}-${String(second).padStart(2, "0")}-${String(third).padStart(2, "0")}`
      : `${third}-${String(second).padStart(2, "0")}-${String(first).padStart(2, "0")}`;
  }
  if (parts.length === 2) {
    const [, month] = parts;
    const { year } = datePartsInBogota();
    return `${year}-${String(month).padStart(2, "0")}-${String(parts[0]).padStart(2, "0")}`;
  }
  return null;
}

function startOfWeekKey(key: string): string {
  const date = new Date(`${key}T12:00:00-05:00`);
  const day = date.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  date.setDate(date.getDate() + diff);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function periodTotals(transactions: CashTransaction[], predicate: (isoDate: string) => boolean) {
  return transactions.reduce((total, transaction) => {
    const isoDate = transactionIsoDate(transaction.fecha);
    if (!isoDate || !predicate(isoDate)) return total;
    total.ingresos += transaction.ingreso;
    total.gastos += transaction.gasto;
    return total;
  }, { ingresos: 0, gastos: 0 });
}

function transactionCutoffDate(wallets: ColombiaCashLedger["wallets"]): string | null {
  if (wallets.length === 0) return null;
  return wallets.reduce((earliest, wallet) => wallet.openingOn < earliest ? wallet.openingOn : earliest, wallets[0].openingOn);
}

function formatPeriodLabel() {
  const { month, year } = datePartsInBogota();
  return new Date(year, month - 1, 1).toLocaleDateString("es-CO", { month: "long", year: "numeric" });
}

function WalletCard({ name, balance, detail, icon, tone }: { name: string; balance: number | null; detail: string; icon: React.ReactNode; tone: "sky" | "amber" }) {
  return (
    <article className="rounded-2xl border border-white/10 bg-white/[0.06] p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">{name}</p>
        <span className={cn("flex size-9 items-center justify-center rounded-xl", tone === "sky" ? "bg-sky-400/15 text-sky-200" : "bg-amber-400/15 text-amber-200")} aria-hidden="true">{icon}</span>
      </div>
      <p className="mt-3 font-mono text-2xl font-bold tracking-tight text-white">{balance === null ? "—" : formatCOP(balance)}</p>
      <p className="mt-1 text-xs text-slate-400">{detail}</p>
    </article>
  );
}

function FlowCard({ label, value, detail, tone }: { label: string; value: number; detail: string; tone: "income" | "expense" | "neutral" }) {
  return (
    <article className={cn("rounded-2xl border p-4", tone === "income" ? "border-emerald-300/20 bg-emerald-300/10" : tone === "expense" ? "border-rose-300/20 bg-rose-300/10" : "border-white/10 bg-white/[0.06]")}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">{label}</p>
        {tone === "income" ? <FiArrowUpRight className="text-emerald-200" aria-hidden="true" size={18} /> : tone === "expense" ? <FiArrowDownRight className="text-rose-200" aria-hidden="true" size={18} /> : <FiActivity className="text-slate-300" aria-hidden="true" size={18} />}
      </div>
      <p className="mt-3 font-mono text-xl font-bold text-white">{formatCOP(value)}</p>
      <p className="mt-1 text-xs text-slate-400">{detail}</p>
    </article>
  );
}

export default async function CajaColombiaPage() {
  const [colombia, categories] = await Promise.all([
    cashLedgerRepository.getCashLedger("colombia"),
    getCajaColombiaCategories(true),
  ]);
  const categoryOptions = categories.filter((category) => category.isActive).map((category) => ({ slug: category.slug, name: category.name, kind: category.entryKind }));
  const availableCategoryOptions = categoryOptions.length > 0 ? categoryOptions : undefined;
  const transactions = colombia.transactions;
  const today = todayKey();
  const monthKey = today.slice(0, 7);
  const weekKey = startOfWeekKey(today);
  const todayTotals = periodTotals(transactions, (date) => date === today);
  const weekTotals = periodTotals(transactions, (date) => date >= weekKey && date <= today);
  const monthTotals = periodTotals(transactions, (date) => date.startsWith(monthKey));
  const cutoffDate = transactionCutoffDate(colombia.wallets);
  const cutoffTotals = cutoffDate
    ? periodTotals(transactions, (date) => date >= cutoffDate)
    : { ingresos: 0, gastos: 0 };
  const historicalTotals = cutoffDate
    ? periodTotals(transactions, (date) => date < cutoffDate)
    : periodTotals(transactions, () => true);
  const cutoffNet = cutoffTotals.ingresos - cutoffTotals.gastos;
  const historicalNet = historicalTotals.ingresos - historicalTotals.gastos;
  const monthNet = monthTotals.ingresos - monthTotals.gastos;
  const bank = colombia.walletBalances.find((wallet) => wallet.walletType === "bank")?.balance ?? null;
  const cash = colombia.walletBalances.find((wallet) => wallet.walletType === "cash")?.balance ?? null;
  const sourceLabel = colombia.dataSource === "postgres" ? "PostgreSQL" : "Google Sheets · histórico";
  const periodLabel = formatPeriodLabel();

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-[1.75rem] bg-slate-950 px-5 py-6 text-white shadow-xl shadow-slate-950/10 sm:px-8 sm:py-8">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-sky-400/15 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 left-1/3 h-32 w-80 bg-amber-400/10 blur-3xl" />
        <div className="relative space-y-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="mb-3 flex flex-wrap items-center gap-2"><span className="rounded-full border border-white/10 bg-white/10 px-3 py-1.5 text-xs font-medium text-slate-200">COP · Caja operativa</span><span className="text-xs text-slate-400">Fuente: {sourceLabel}</span></div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-slate-400"><FiGlobe aria-hidden="true" size={14} />Posición disponible</div>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Caja Colombia</h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">Controla cuánto dinero está disponible en banco y efectivo, sin confundirlo con el flujo histórico.</p>
            </div>
            <CajaColombiaQuickAction categories={availableCategoryOptions} />
          </div>

          <div className="grid gap-4 lg:grid-cols-[1.2fr_.8fr]">
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-5 sm:p-6">
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-slate-400">Saldo disponible real</p>
              <p className="mt-3 font-mono text-3xl font-semibold tracking-tight text-white sm:text-4xl">{colombia.availableBalance === null ? "Configura PostgreSQL" : formatCOP(colombia.availableBalance)}</p>
              <p className="mt-2 text-sm text-slate-400">Banco + efectivo · corte {colombia.balanceAsOf ?? "pendiente"}</p>
              <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/10 pt-4">
                <div><p className="text-xs text-slate-400">Flujo neto del mes</p><p className={cn("mt-1 font-mono text-sm", monthNet >= 0 ? "text-emerald-200" : "text-rose-200")}>{formatCOP(monthNet)}</p></div>
                <div><p className="text-xs text-slate-400">Movimientos registrados</p><p className="mt-1 font-mono text-sm text-white">{transactions.length}</p></div>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
              <WalletCard name="Cuenta bancaria" balance={bank} detail="Disponible en banco" icon={<FiCreditCard size={18} />} tone="sky" />
              <WalletCard name="Efectivo" balance={cash} detail="Dinero físico disponible" icon={<FiPocket size={18} />} tone="amber" />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FlowCard label="Hoy" value={todayTotals.ingresos - todayTotals.gastos} detail={`${formatCOP(todayTotals.ingresos)} ingresos · ${formatCOP(todayTotals.gastos)} egresos`} tone="neutral" />
            <FlowCard label="Esta semana" value={weekTotals.ingresos - weekTotals.gastos} detail="Lunes a hoy" tone={weekTotals.ingresos - weekTotals.gastos >= 0 ? "income" : "expense"} />
            <FlowCard label={periodLabel} value={monthNet} detail={`${formatCOP(monthTotals.ingresos)} ingresos · ${formatCOP(monthTotals.gastos)} egresos`} tone={monthNet >= 0 ? "income" : "expense"} />
          </div>
        </div>
      </section>

      {colombia.availableBalance === null && (
        <aside className="flex gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] px-4 py-3 text-sm" aria-label="Fuente de datos en transición">
          <FiInfo aria-hidden="true" className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" size={17} />
          <p className="leading-6 text-muted-foreground">La caja todavía está leyendo el histórico de Sheets. El saldo real de banco y efectivo aparecerá al activar PostgreSQL con el corte inicial configurado.</p>
        </aside>
      )}

      <section className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3"><CardTitle className="text-base">Flujo desde el corte inicial</CardTitle><p className="text-sm text-muted-foreground">Solo movimientos que pueden modificar el saldo disponible actual{cutoffDate ? ` · desde ${cutoffDate.split("-").reverse().join("/")}` : ""}.</p></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <div><p className="text-xs uppercase tracking-[0.12em] text-muted-foreground">Ingresos desde corte</p><p className="mt-2 font-mono text-xl font-bold text-emerald-600 dark:text-emerald-400">{formatCOP(cutoffTotals.ingresos)}</p></div>
            <div><p className="text-xs uppercase tracking-[0.12em] text-muted-foreground">Egresos desde corte</p><p className="mt-2 font-mono text-xl font-bold text-rose-600 dark:text-rose-400">{formatCOP(cutoffTotals.gastos)}</p></div>
            <div><p className="text-xs uppercase tracking-[0.12em] text-muted-foreground">Flujo neto desde corte</p><p className={cn("mt-2 font-mono text-xl font-bold", cutoffNet >= 0 ? "text-sky-600 dark:text-sky-400" : "text-rose-600 dark:text-rose-400")}>{formatCOP(cutoffNet)}</p></div>
          </CardContent>
        </Card>
        <Card id="nuevo-movimiento" className="scroll-mt-24 border-sky-500/20 bg-sky-500/[0.03]">
          <CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-base"><FiTrendingUp className="text-sky-500" size={16} />Operación diaria</CardTitle></CardHeader>
          <CardContent><p className="text-sm leading-6 text-muted-foreground">Registra cada entrada o salida indicando si afecta la cuenta bancaria o el efectivo.</p><div className="mt-4"><CajaColombiaQuickAction variant="outline" categories={availableCategoryOptions} /></div></CardContent>
        </Card>
      </section>

      <aside className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm dark:border-white/10 dark:bg-white/[0.04]" aria-label="Histórico anterior al corte">
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div><p className="font-semibold">Histórico anterior al corte</p><p className="text-muted-foreground">Se conserva para consulta, pero no se mezcla con el saldo disponible actual.</p></div>
          <p className={cn("shrink-0 font-mono text-base font-bold", historicalNet >= 0 ? "text-sky-600 dark:text-sky-400" : "text-rose-600 dark:text-rose-400")}>Flujo histórico: {formatCOP(historicalNet)}</p>
        </div>
      </aside>

      <section id="movimientos" className="scroll-mt-24">
        <Tabs defaultValue="graficos">
          <TabsList><TabsTrigger value="graficos">Gráficos</TabsTrigger><TabsTrigger value="ranking">Distribución</TabsTrigger><TabsTrigger value="transacciones">Movimientos</TabsTrigger><TabsTrigger value="categorias">Categorías</TabsTrigger></TabsList>
          <TabsContent value="graficos" className="mt-6"><CajaColombiaCharts summary={colombia.summary} transactions={transactions} /></TabsContent>
          <TabsContent value="ranking" className="mt-6"><RankingSection transactions={transactions} currency="COP" /></TabsContent>
          <TabsContent value="transacciones" className="mt-6"><CajaColombiaGrud transactions={transactions} categories={availableCategoryOptions} /></TabsContent>
          <TabsContent value="categorias" className="mt-6"><CajaColombiaCategoriesManager categories={categories} /></TabsContent>
        </Tabs>
      </section>
    </div>
  );
}
