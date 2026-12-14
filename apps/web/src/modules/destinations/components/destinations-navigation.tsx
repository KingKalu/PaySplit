"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Bell, Search } from "lucide-react";
import { assets } from "../../../config/assets";
import styles from "./destinations-page.module.css";

type DestinationsNavigationProps = {
  userName: string;
  onSearch: () => void;
  activeItem?:
    "dashboard" | "transactions" | "destinations" | "split-rules" | "settings";
  searchOpen?: boolean;
  hasUnreadNotifications?: boolean;
  notificationsOpen?: boolean;
  onNotificationsClick?: () => void;
};

export function DestinationsNavigation({
  userName,
  onSearch,
  activeItem = "destinations",
  searchOpen,
  hasUnreadNotifications = true,
  notificationsOpen,
  onNotificationsClick,
}: DestinationsNavigationProps) {
  const [showNotifications, setShowNotifications] = useState(false);
  const isNotificationsOpen = notificationsOpen ?? showNotifications;
  const initials = userName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  const firstName = userName.trim().split(/\s+/)[0] || "User";

  return (
    <header className={styles.header}>
      <Link
        aria-label="PaySplit dashboard"
        className={styles.brand}
        href="/dashboard"
      >
        <Image
          alt=""
          className={styles.brandMark}
          height={18}
          src={assets.brandMark}
          width={18}
        />
        <span>Paysplit</span>
      </Link>
      <nav aria-label="Main navigation" className={styles.navigation}>
        <Link
          aria-current={activeItem === "dashboard" ? "page" : undefined}
          className={activeItem === "dashboard" ? styles.navActive : ""}
          href="/dashboard"
        >
          Dashboard
        </Link>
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
          Destination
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
            searchOpen
              ? "Close search"
              : activeItem === "transactions"
                ? "Search transactions"
                : activeItem === "destinations"
                  ? "Search destinations"
                  : activeItem === "split-rules"
                    ? "Search split rules"
                    : activeItem === "settings"
                      ? "Search profile and settings"
                      : "Search dashboard"
          }
          aria-expanded={searchOpen}
          className={styles.iconButton}
          onClick={onSearch}
          type="button"
        >
          <Search aria-hidden="true" size={17} />
        </button>
        <div className={styles.notificationWrap}>
          <button
            aria-expanded={isNotificationsOpen}
            aria-label="Notifications"
            className={styles.iconButton}
            onClick={() => {
              if (onNotificationsClick) {
                onNotificationsClick();
              } else {
                setShowNotifications((shown) => !shown);
              }
            }}
            type="button"
          >
            <Bell aria-hidden="true" size={17} />
            {hasUnreadNotifications && (
              <span className={styles.notificationDot} />
            )}
          </button>
          {!onNotificationsClick && isNotificationsOpen && (
            <div className={styles.notificationPopover} role="status">
              <strong>Notifications</strong>
              <p>You’re all caught up.</p>
            </div>
          )}
        </div>
        <Link
          aria-label={`Profile and settings for ${userName}`}
          className={styles.profileLink}
          href="/settings"
        >
          <span className={styles.avatar}>{initials || "U"}</span>
          <span>{firstName}</span>
        </Link>
      </div>
    </header>
  );
}
