import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { listAccessibleDocuments } from "@/lib/documents";
import { DashboardClient } from "@/components/DashboardClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  const documents = await listAccessibleDocuments(user.id, "all");

  return (
    <DashboardClient
      initialUser={user}
      users={[]}
      initialDocuments={documents}
    />
  );
}
