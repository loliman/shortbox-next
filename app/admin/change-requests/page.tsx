import WorkspacePageShell from "@/src/components/app-shell/WorkspacePageShell";
import ChangeRequests from "@/src/components/admin/ChangeRequests";
import { readChangeRequestsPage } from "@/src/lib/read/change-requests-read";
import { resolveWorkspacePage } from "@/src/lib/routes/app-page";
import { requirePageAdminSession } from "@/src/lib/server/guards";

export default async function ChangeRequestsPage() {
  const [session, page, initialPage] = await Promise.all([
    requirePageAdminSession(),
    resolveWorkspacePage({ us: false, session: "admin" }),
    readChangeRequestsPage({
      page: 1,
      pageSize: 25,
      order: "createdAt",
      direction: "asc",
    }),
  ]);

  return (
    <WorkspacePageShell
      selected={page.selected}
      level={page.level}
      us={page.us}
      query={page.query}
      session={session}
      changeRequestsCount={initialPage.totalCount}
    >
      <ChangeRequests
        selected={page.selected}
        level={page.level}
        us={page.us}
        session={session}
        query={page.query}
        initialPage={initialPage}
        changeRequestsCount={initialPage.totalCount}
      />
    </WorkspacePageShell>
  );
}
