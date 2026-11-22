import { getCashReconciliationOverview } from "@/lib/finance/cash-reconciliation";
import CashReconciliationManager from "./CashReconciliationManager";

export const dynamic = "force-dynamic";

export default async function CuadreCajaPage() {
  const overview = await getCashReconciliationOverview();
  return <CashReconciliationManager overview={overview} />;
}
