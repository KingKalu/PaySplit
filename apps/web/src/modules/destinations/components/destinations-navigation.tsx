"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell, Search, WalletCards } from "lucide-react";
import styles from "./destinations-page.module.css";

type DestinationsNavigationProps = {
  userName: string;
  onSearch: () => void;
  activeItem?: "transactions" | "destinations" | "split-rules" | "settings";
};

export function DestinationsNavigation({
  userName,
  onSearch,
  activeItem = "destinations",
}: DestinationsNavigationProps) {
  const [showNotifications, setShowNotifications] = useState(false);
  const initials = userName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <header className={styles.header}>
      <Link
        aria-label="PaySplit dashboard"
        className={styles.brand}
        href="/dashboard"
      >
        <span className={styles.brandMark}>
          <WalletCards aria-hidden="true" size={18} />
        </span>
        <span>PaySplit</span>
      </Link>
      <nav aria-label="Main navigation" className={styles.navigation}>
        <Link href="/dashboard">Dashboard</Link>
        <Link
          aria-current={activeItem === "transactions" ? "page" : undefined}
          className={activeItem === "transactions" ? styles.navActive : ""}
          href="/transactions"
        >
          Transactions
        </Link>
        <Link
          aria-current={activeItem === "destinations" ? "page" : undefined}
          className={activeItem === "destinations" ? styles.navActive : ""}
          href="/destinations"
        >
          Destinations
        </Link>
        <Link
          aria-current={activeItem === "split-rules" ? "page" : undefined}
          className={activeItem === "split-rules" ? styles.navActive : ""}
          href="/split-rules"
        >
          Split Rules
        </Link>
      </nav>
      <div className={styles.userArea}>
        <button
          aria-label={
            activeItem === "transactions"
              ? "Search transactions"
              : activeItem === "destinations"
                ? "Search destinations"
                : activeItem === "split-rules"
                  ? "Search split rules"
                  : "Search profile and settings"
          }
          className={styles.iconButton}
          onClick={onSearch}
          type="button"
        >
          <Search aria-hidden="true" size={17} />
        </button>
        <div className={styles.notificationWrap}>
          <button
            aria-expanded={showNotifications}
            aria-label="Notifications"
            className={styles.iconButton}
            onClick={() => setShowNotifications((shown) => !shown)}
            type="button"
          >
            <Bell aria-hidden="true" size={17} />
            <span className={styles.notificationDot} />
          </button>
          {showNotifications && (
            <div className={styles.notificationPopover} role="status">
              <strong>Notifications</strong>
              <p>You’re all caught up.</p>
            </div>
          )}
        </div>
        <Link
          aria-label={`Profile and settings for ${userName}`}
          className={styles.avatar}
          href="/settings"
        >
          {initials || "U"}
        </Link>
      </div>
    </header>
  );
}
