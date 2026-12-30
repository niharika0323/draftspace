import { redirect } from "next/navigation";
import { getSessionUser, listDemoUsers } from "@/lib/auth";
import { LoginClient } from "@/components/LoginClient";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) {
    redirect("/");
  }
  const users = await listDemoUsers();
  return <LoginClient users={users} />;
}
