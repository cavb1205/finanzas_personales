import { FiHome } from "react-icons/fi";
import { Separator } from "@/components/ui/separator";
import { realEstateRepository } from "@/lib/real-estate/repository";
import InmuebleWorkspace from "./InmuebleWorkspace";

export const dynamic = "force-dynamic";

export default async function InmueblePage() {
  const overview = await realEstateRepository.getOverview();
  return (
    <div className="space-y-8">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-500/10">
          <FiHome size={18} className="text-violet-500" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Inmueble</h1>
          <p className="text-sm text-muted-foreground">Seguimiento de la inversión Fortezza Living · COP</p>
        </div>
      </div>
      <Separator />
      <InmuebleWorkspace overview={overview} />
    </div>
  );
}

