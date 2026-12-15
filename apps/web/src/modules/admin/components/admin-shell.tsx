"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { Bell, ChevronDown, LogOut, Search } from "lucide-react";
import { useSignOutMutation } from "../../auth/mutations/use-auth-mutations";
import { useCurrentUserQuery } from "../../auth/queries/use-current-user-query";
import { assets } from "../../../config/assets";
import styles from "./admin.module.css";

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
          <button
            type="button"
            className={styles.primaryButton}
            onClick={() => void refetch()}
          >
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
  const [showUserMenu, setShowUserMenu] = useState(false);
  const firstName = user?.name.trim().split(/\s+/)[0] ?? "Admin";
  const avatarInitials =
    user?.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] ?? "")
      .join("")
      .toUpperCase() || "A";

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

            <nav
              className={styles.settingsNavigation}
              aria-label="Admin navigation"
            >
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
                <span
                  className={styles.settingsHeaderAvatar}
                  aria-hidden="true"
                >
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
    <div className={styles.overviewConsole}>
      <div className={styles.overviewApp}>
        <header className={styles.overviewTopbar}>
          <Link
            className={styles.overviewBrand}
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

          <nav
            className={styles.overviewNavigation}
            aria-label="Admin navigation"
          >
            {settingsNavigation.map(({ href, label }) => {
              const active =
                href === "/admin"
                  ? pathname === href
                  : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`${styles.overviewNavLink} ${active ? styles.overviewNavLinkActive : ""}`}
                  aria-current={active ? "page" : undefined}
                >
                  {label}
                </Link>
              );
            })}
          </nav>

          <div className={styles.overviewHeaderActions}>
            <span className={styles.overviewHeaderIcon} aria-hidden="true">
              <Search size={15} strokeWidth={1.7} />
            </span>
            <span className={styles.overviewHeaderIcon} aria-hidden="true">
              <Bell size={15} strokeWidth={1.7} />
            </span>
            <div className={styles.overviewProfile}>
              <button
                type="button"
                className={styles.overviewProfileButton}
                aria-expanded={showUserMenu}
                aria-label={`Account menu for ${firstName}`}
                onClick={() => setShowUserMenu((open) => !open)}
              >
                <span className={styles.overviewAvatar} aria-hidden="true">
                  {avatarInitials}
                </span>
                <span>{firstName}</span>
                <ChevronDown aria-hidden="true" size={12} />
              </button>
              {showUserMenu && (
                <div className={styles.overviewProfileMenu}>
                  <div className={styles.overviewProfileIdentity}>
                    <strong>{user?.name ?? "Administrator"}</strong>
                    <span>Administrator</span>
                  </div>
                  <button
                    type="button"
                    className={styles.overviewSignOutButton}
                    onClick={() => void handleSignOut()}
                    disabled={signOutMutation.isPending}
                  >
                    <LogOut size={15} />
                    {signOutMutation.isPending ? "Signing out…" : "Sign out"}
                  </button>
                  {signOutError && (
                    <p className={styles.overviewSignOutError} role="alert">
                      {signOutError}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>
        <main className={styles.overviewContent}>{children}</main>
      </div>
    </div>
  );
}
