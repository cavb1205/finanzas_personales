import { FiDollarSign } from "react-icons/fi";
import RankingSection from "./RankingSection";
import CajaChileCrud from "./CajaChileCrud";
import { cashLedgerRepository } from "@/lib/finance";
import { Separator } from "@/components/ui/separator";
import CajaChileCharts from "./CajaChileCharts";
import ProyeccionCard from "./ProyeccionCard";
import AlertaGasto from "./AlertaGasto";
import ComparacionMeses from "./ComparacionMeses";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import CajaChileOverview from "./CajaChileOverview";
import CajaChileBudgetSummary from "./CajaChileBudgetSummary";
import { getCajaChileBudgetOverview } from "@/lib/finance/caja-chile-budgets";
import { getCajaChileCategories } from "@/lib/finance/caja-chile-categories";
import { getCajaChileRecurringOverview } from "@/lib/finance/caja-chile-recurring";
import CajaChileRecurringPanel from "./CajaChileRecurringPanel";
import CajaChileActionPanel from "./CajaChileActionPanel";
import CajaChileShortTermPanel from "./CajaChileShortTermPanel";

export const dynamic = "force-dynamic";

export default async function CajaChilePage() {
  const [{ transactions, summary }, budgetOverview, categories, recurringOverview] = await Promise.all([
    cashLedgerRepository.getCashLedger("chile"),
    getCajaChileBudgetOverview(),
    getCajaChileCategories(),
    getCajaChileRecurringOverview(),
  ]);

  const chileDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Santiago",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const chilePart = (type: Intl.DateTimeFormatPartTypes) => chileDate.find((part) => part.type === type)?.value;
  const currentMonthKey = `${chilePart("year")}-${chilePart("month")}`;


  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-500/10">
            <FiDollarSign size={18} className="text-rose-500" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Caja Chile</h1>
            <p className="text-sm text-muted-foreground">Flujo personal y control de gasto · CLP</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2"><Link href="/caja-chile/categorizar" className={buttonVariants({ variant: "outline", className: "min-h-11" })}>Categorizar historial</Link><Link href="/caja-chile/categorias" className={buttonVariants({ variant: "outline", className: "min-h-11" })}>Categorías</Link><Link href="/caja-chile/recurrentes" className={buttonVariants({ variant: "outline", className: "min-h-11" })}>Recurrentes{recurringOverview && recurringOverview.rules.length > 0 ? ` (${recurringOverview.rules.filter((rule) => rule.isActive).length})` : ""}</Link></div>
      </div>

      <Separator />

      <CajaChileOverview transactions={transactions} />

      <CajaChileShortTermPanel transactions={transactions} budgetOverview={budgetOverview} />

      <CajaChileActionPanel transactions={transactions} budgetOverview={budgetOverview} recurringOverview={recurringOverview} />

      <CajaChileBudgetSummary overview={budgetOverview} />

      <CajaChileRecurringPanel overview={recurringOverview} />

      <AlertaGasto summary={summary} />

      <ProyeccionCard summary={summary} currentMonthKey={currentMonthKey} />

      <Tabs defaultValue="analisis">
        <TabsList aria-label="Secciones de Caja Chile">
          <TabsTrigger value="analisis">Análisis</TabsTrigger>
          <TabsTrigger value="ranking">Histórico</TabsTrigger>
          <TabsTrigger value="transacciones">Transacciones</TabsTrigger>
        </TabsList>

        <TabsContent value="analisis" className="mt-6 space-y-6">
          <CajaChileCharts summary={summary} transactions={transactions} />
          <ComparacionMeses summary={summary} />
        </TabsContent>

        <TabsContent value="ranking" className="mt-6">
          <RankingSection transactions={transactions} />
        </TabsContent>

        <TabsContent value="transacciones" className="mt-6" id="transacciones">
          <CajaChileCrud transactions={transactions} currency="CLP" categories={categories} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
