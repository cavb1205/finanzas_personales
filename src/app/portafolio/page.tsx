import { FiBriefcase } from "react-icons/fi";
import { getPortfolioSnapshot } from "@/lib/finance/portfolio";
import { Separator } from "@/components/ui/separator";
import PortfolioWorkspace from "./PortfolioWorkspace";

export const dynamic = "force-dynamic";

export default async function PortafolioPage() {
  const snapshot = await getPortfolioSnapshot();
  return (
    <div className="space-y-8">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10">
          <FiBriefcase size={18} className="text-emerald-500" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Portafolio</h1>
          <p className="text-sm text-muted-foreground">Valor, costo promedio y rendimiento de tus inversiones · USD</p>
        </div>
      </div>
      <Separator />
      <PortfolioWorkspace snapshot={snapshot} />
    </div>
  );
}
