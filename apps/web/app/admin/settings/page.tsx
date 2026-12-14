import { AdminGuard } from "../../../src/modules/admin/components/admin-shell";
import { AdminSettingsPage } from "../../../src/modules/admin/components/admin-settings-page";

export default function AdminSettingsRoute() {
  return (
    <AdminGuard>
      <AdminSettingsPage />
    </AdminGuard>
  );
}
