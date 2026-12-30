import { redirect } from "next/navigation";
import { getSessionUser, listDemoUsers } from "@/lib/auth";
import { listAccessibleDocuments } from "@/lib/documents";
import { DashboardClient } from "@/components/DashboardClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  const [users, documents] = await Promise.all([
    listDemoUsers(),
    listAccessibleDocuments(user.id, "all"),
  ]);

  return (
    <DashboardClient
      initialUser={user}
      users={users}
      initialDocuments={documents}
    />
  );
}
