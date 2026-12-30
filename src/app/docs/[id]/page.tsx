import Link from "next/link";
import { redirect } from "next/navigation";
import { Lock } from "lucide-react";
import { getSessionUser, listDemoUsers } from "@/lib/auth";
import { getDocumentForUser } from "@/lib/documents";
import { isAppError } from "@/lib/errors";
import { DocumentEditorClient } from "@/components/DocumentEditorClient";

export const dynamic = "force-dynamic";

export default async function DocumentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  const { id } = await params;
  const users = await listDemoUsers();

  try {
    const document = await getDocumentForUser(id, user.id);
    return (
      <DocumentEditorClient
        initialDocument={document}
        currentUser={user}
        users={users}
      />
    );
  } catch (error) {
    const message = isAppError(error)
      ? error.message
      : "Unable to load this document.";
    const status = isAppError(error) ? error.status : 500;

    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-lg font-semibold text-slate-900">
            {status === 404 ? "Document not found" : "Access denied"}
          </h1>
          <p className="mt-2 text-sm text-slate-500">{message}</p>
          <Link
            href="/"
            className="mt-6 inline-flex items-center justify-center rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800"
          >
            Back to Documents
          </Link>
        </div>
      </div>
    );
  }
}
