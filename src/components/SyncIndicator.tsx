import { FiClock } from "react-icons/fi";

export default function SyncIndicator() {
  return (
    <div className="flex items-center gap-1.5 text-xs text-muted-foreground/60">
      <FiClock size={11} />
      <span>Datos con caché de hasta 5 min</span>
    </div>
  );
}
