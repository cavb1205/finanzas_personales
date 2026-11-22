import { currentPayrollWeekStart, payrollWeekStartForDate } from "@/lib/finance/treasury-payroll-calculations";
import { getTreasuryPayrollOverview } from "@/lib/finance/treasury-payroll";
import PayrollManager from "./PayrollManager";

export const dynamic = "force-dynamic";

type PageProps = { searchParams?: Promise<{ semana?: string | string[] }> };

function selectedWeek(value: string | string[] | undefined): string {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (!candidate || !/^\d{4}-\d{2}-\d{2}$/.test(candidate)) return currentPayrollWeekStart();
  try {
    return payrollWeekStartForDate(candidate) === candidate ? candidate : currentPayrollWeekStart();
  } catch {
    return currentPayrollWeekStart();
  }
}

export default async function SueldosPage({ searchParams }: PageProps) {
  const params = searchParams ? await searchParams : undefined;
  return <PayrollManager overview={await getTreasuryPayrollOverview(selectedWeek(params?.semana))} />;
}
