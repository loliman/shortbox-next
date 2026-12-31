import { countChangeRequests } from "@/src/lib/read/issue-read";
import { readHasActivePreviewImportQueue } from "@/src/lib/read/preview-import-read";
import { readServerSession } from "@/src/lib/server/session";
import PersistentCatalogShell from "@/src/components/app-shell/PersistentCatalogShell";


export default async function DeLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await readServerSession();
  const [changeRequestsCount, previewImportActive] = session?.canAdmin
    ? await Promise.all([
        countChangeRequests().catch(() => 0),
        readHasActivePreviewImportQueue().catch(() => false),
      ])
    : [0, false];

  return (
    <PersistentCatalogShell
      us={false}
      session={session}
      changeRequestsCount={changeRequestsCount}
      previewImportActive={previewImportActive}
    >
      {children}
    </PersistentCatalogShell>
  );
}
