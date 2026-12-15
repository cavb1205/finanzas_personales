import { FiDollarSign } from "react-icons/fi";
import RankingSection from "./RankingSection";
import CajaChileCrud from "./CajaChileCrud";
import { cashLedgerRepository } from "@/lib/finance";
import CajaChileCharts from "./CajaChileCharts";
import ProyeccionCard from "./ProyeccionCard";
import AlertaGasto from "./AlertaGasto";
import { getCajaChileAlertSettings } from "@/lib/finance/caja-chile-alert-settings";
import ComparacionMeses from "./ComparacionMeses";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import Link from "next/link";
import CajaChileOverview, { CajaChileBreakdown } from "./CajaChileOverview";
import CajaChileBudgetSummary from "./CajaChileBudgetSummary";
import { getCajaChileBudgetOverview } from "@/lib/finance/caja-chile-budgets";
import { getCajaChileCategories } from "@/lib/finance/caja-chile-categories";
import { getCajaChileRecurringOverview } from "@/lib/finance/caja-chile-recurring";
import CajaChileRecurringPanel from "./CajaChileRecurringPanel";
import CajaChileActionPanel from "./CajaChileActionPanel";
import CajaChileShortTermPanel from "./CajaChileShortTermPanel";

export const dynamic = "force-dynamic";

export default async function CajaChilePage() {
  const alertSettings = await getCajaChileAlertSettings();
  const [{ transactions, summary }, budgetOverview, categories, recurringOverview] = await Promise.all([
    cashLedgerRepository.getCashLedger("chile"),
    getCajaChileBudgetOverview({ threshold: alertSettings.budgetThresholdPct / 100, enabled: alertSettings.budgetAlertEnabled }),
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


  const activeRecurring = recurringOverview ? recurringOverview.rules.filter((rule) => rule.isActive).length : 0;
  const manageLinks = [
    { href: "/caja-chile/presupuestos", label: "Presupuestos" },
    { href: "/caja-chile/alertas", label: "Alertas" },
    { href: "/caja-chile/categorias", label: "Categorías" },
    { href: "/caja-chile/recurrentes", label: activeRecurring > 0 ? `Recurrentes (${activeRecurring})` : "Recurrentes" },
    { href: "/caja-chile/categorizar", label: "Categorizar historial" },
  ];

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-500/10">
            <FiDollarSign aria-hidden="true" size={18} className="text-rose-500" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Caja Chile</h1>
            <p className="text-sm text-muted-foreground">Tus ingresos y gastos del día a día · CLP</p>
          </div>
        </div>
        <nav aria-label="Configurar Caja Chile" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
          {manageLinks.map((link) => (
            <Link key={link.href} href={link.href} className="inline-flex min-h-10 shrink-0 items-center rounded-full border bg-card px-4 text-sm font-medium transition-colors hover:bg-muted">
              {link.label}
            </Link>
          ))}
        </nav>
      </header>

      <CajaChileOverview transactions={transactions} />

      <AlertaGasto summary={summary} threshold={alertSettings.unusualSpendThresholdPct / 100} enabled={alertSettings.unusualSpendEnabled} />

      <Tabs defaultValue="movimientos">
        <TabsList aria-label="Secciones de Caja Chile" className="w-full sm:w-fit">
          <TabsTrigger value="movimientos">Movimientos</TabsTrigger>
          <TabsTrigger value="resumen">Resumen</TabsTrigger>
          <TabsTrigger value="graficos">Gráficos</TabsTrigger>
          <TabsTrigger value="historico">Histórico</TabsTrigger>
        </TabsList>

        <TabsContent value="movimientos" className="mt-6" id="transacciones">
          <CajaChileCrud transactions={transactions} currency="CLP" categories={categories} />
        </TabsContent>

        <TabsContent value="resumen" className="mt-6 space-y-6">
          <CajaChileShortTermPanel transactions={transactions} budgetOverview={budgetOverview} />
          <CajaChileActionPanel transactions={transactions} budgetOverview={budgetOverview} recurringOverview={recurringOverview} settings={alertSettings} />
          <CajaChileBudgetSummary overview={budgetOverview} />
          <CajaChileRecurringPanel overview={recurringOverview} />
          <ProyeccionCard summary={summary} currentMonthKey={currentMonthKey} />
          <CajaChileBreakdown transactions={transactions} />
        </TabsContent>

        <TabsContent value="graficos" className="mt-6 space-y-6">
          <CajaChileCharts summary={summary} transactions={transactions} />
          <ComparacionMeses summary={summary} />
        </TabsContent>

        <TabsContent value="historico" className="mt-6">
          <RankingSection transactions={transactions} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
