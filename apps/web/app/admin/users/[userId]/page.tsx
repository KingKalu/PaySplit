import { AdminGuard } from "../../../../src/modules/admin/components/admin-shell";
import { AdminUserDetailPage } from "../../../../src/modules/admin/components/admin-user-detail-page";

export default async function AdminUserDetailsRoute({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { userId } = await params;

  return (
    <AdminGuard>
      <AdminUserDetailPage userId={userId} />
    </AdminGuard>
  );
}
