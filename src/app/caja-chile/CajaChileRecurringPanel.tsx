import type { CajaChileRecurringOverview } from "@/lib/finance/caja-chile-recurring";
import RecurringSchedule from "./RecurringSchedule";

export default function CajaChileRecurringPanel({ overview }: { overview: CajaChileRecurringOverview | null }) {
  if (!overview) return null;
  return <RecurringSchedule occurrences={overview.occurrences} compact />;
}
