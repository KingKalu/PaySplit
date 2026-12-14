import { AdminGuard } from "../../../src/modules/admin/components/admin-shell";
import { AdminUsersPage } from "../../../src/modules/admin/components/admin-users-page";

export default function AdminUsersRoute() {
  return (
    <AdminGuard>
      <AdminUsersPage />
    </AdminGuard>
  );
}
