import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/**
 * The executive view now lives at the root dashboard. Keep this route as a
 * compatibility redirect for old bookmarks and shared links.
 */
export default function ResumenPage() {
  redirect("/");
}
