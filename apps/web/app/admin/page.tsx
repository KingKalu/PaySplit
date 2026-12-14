import { AdminGuard } from "../../src/modules/admin/components/admin-shell";
import { AdminOverviewPage } from "../../src/modules/admin/components/admin-overview-page";

export default function AdminOverviewRoute() {
  return (
    <AdminGuard>
      <AdminOverviewPage />
    </AdminGuard>
  );
}
