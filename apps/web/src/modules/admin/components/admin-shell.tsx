"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Bell,
  LayoutDashboard,
  LogOut,
  Search,
  Settings,
  Users,
  WalletCards,
} from "lucide-react";
import { useSignOutMutation } from "../../auth/mutations/use-auth-mutations";
import { useCurrentUserQuery } from "../../auth/queries/use-current-user-query";
import { assets } from "../../../config/assets";
import styles from "./admin.module.css";

const navigation = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/users", label: "Manage users", icon: Users },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

const settingsNavigation = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/users", label: "Manage Users" },
  { href: "/admin/settings", label: "Settings" },
];

export function AdminGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { data: user, error, isLoading, refetch } = useCurrentUserQuery();

  useEffect(() => {
    if (!isLoading && !error && !user) {
      router.replace("/admin/login");
    } else if (!isLoading && user && user.role !== "ADMIN") {
      router.replace("/admin/login");
    }
  }, [error, isLoading, router, user]);

  if (error) {
    return (
      <main className={styles.accessState}>
        <div>
          <h1>Could not verify admin access</h1>
          <p>Check your connection and try again.</p>
          <button type="button" className={styles.primaryButton} onClick={() => void refetch()}>
            Try again
          </button>
        </div>
      </main>
    );
  }

  if (isLoading || !user || user.role !== "ADMIN") {
    return (
      <main className={styles.accessState}>
        <span className={styles.spinner} />
        <p>Verifying admin access…</p>
      </main>
    );
  }

  return <AdminShell>{children}</AdminShell>;
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: user } = useCurrentUserQuery();
  const signOutMutation = useSignOutMutation();
  const [signOutError, setSignOutError] = useState("");

  const handleSignOut = async () => {
    setSignOutError("");
    try {
      await signOutMutation.mutateAsync();
      router.replace("/admin/login");
    } catch {
      setSignOutError("Could not sign out. Please try again.");
    }
  };

  if (pathname.startsWith("/admin/settings")) {
    const firstName = user?.name.trim().split(/\s+/)[0] ?? "Admin";
    const avatarInitials =
      user?.name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0] ?? "")
        .join("")
        .toUpperCase() || "A";

    return (
      <div className={`${styles.console} ${styles.settingsConsole}`}>
        <div className={styles.settingsApp}>
          <header className={styles.settingsTopbar}>
            <Link
              className={styles.settingsBrand}
              href="/admin"
              aria-label="PaySplit admin overview"
            >
              <Image
                src={assets.brandMark}
                alt=""
                width={20}
                height={20}
                priority
              />
              <span>Paysplit</span>
            </Link>

            <nav className={styles.settingsNavigation} aria-label="Admin navigation">
              {settingsNavigation.map(({ href, label }) => {
                const active =
                  href === "/admin"
                    ? pathname === href
                    : pathname.startsWith(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    className={`${styles.settingsNavLink} ${active ? styles.settingsNavLinkActive : ""}`}
                    aria-current={active ? "page" : undefined}
                  >
                    {label}
                  </Link>
                );
              })}
            </nav>

            <div className={styles.settingsHeaderActions}>
              <span className={styles.settingsHeaderIcon} aria-hidden="true">
                <Search size={15} strokeWidth={1.7} />
              </span>
              <span className={styles.settingsHeaderIcon} aria-hidden="true">
                <Bell size={15} strokeWidth={1.7} />
              </span>
              <span className={styles.settingsHeaderUser}>
                <span className={styles.settingsHeaderAvatar} aria-hidden="true">
                  {avatarInitials}
                </span>
                {firstName}
              </span>
            </div>
          </header>
          <main className={styles.settingsPageContent}>{children}</main>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.console}>
      <aside className={styles.sidebar}>
        <Link className={styles.brand} href="/admin" aria-label="PaySplit admin overview">
          <span className={styles.brandIcon}>
            <WalletCards size={21} />
          </span>
          <span>Pay<span className={styles.brandAccent}>Split</span></span>
          <small>ADMIN</small>
        </Link>

        <div className={styles.navCaption}>WORKSPACE</div>
        <nav className={styles.navigation} aria-label="Admin navigation">
          {navigation.map(({ href, label, icon: Icon }) => {
            const active =
              href === "/admin" ? pathname === href : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`${styles.navLink} ${active ? styles.navLinkActive : ""}`}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={18} />
                <span>{label}</span>
                {active && <span className={styles.navIndicator} />}
              </Link>
            );
          })}
        </nav>

        <div className={styles.sidebarBottom}>
          <div className={styles.helpCard}>
            <span className={styles.helpIcon}><ArrowUpRight size={17} /></span>
            <strong>Need help?</strong>
            <span>Contact the PaySplit team.</span>
          </div>
          <button
            type="button"
            className={styles.signOutButton}
            onClick={() => void handleSignOut()}
            disabled={signOutMutation.isPending}
          >
            <LogOut size={17} />
            <span>{signOutMutation.isPending ? "Signing out…" : "Sign out"}</span>
          </button>
          {signOutError && (
            <p className={`${styles.alert} ${styles.alertError}`} role="alert">
              {signOutError}
            </p>
          )}
        </div>
      </aside>

      <div className={styles.consoleMain}>
        <header className={styles.topbar}>
          <div className={styles.breadcrumb}>Admin <span>/</span> PaySplit</div>
          <div className={styles.adminIdentity}>
            <div className={styles.avatar}>{user?.name?.slice(0, 1).toUpperCase() ?? "A"}</div>
            <div className={styles.adminIdentityText}>
              <strong>{user?.name ?? "Administrator"}</strong>
              <span>Administrator</span>
            </div>
          </div>
        </header>
        <main className={styles.pageContent}>{children}</main>
      </div>
    </div>
  );
}
