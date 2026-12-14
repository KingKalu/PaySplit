import { AdminResetPasswordPage } from "../../../src/modules/admin/components/admin-auth-pages";

export default async function AdminResetPasswordRoute({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  return <AdminResetPasswordPage token={token ?? ""} />;
}
