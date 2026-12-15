"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { assets } from "../../../config/assets";
import styles from "./dashboard-banner-carousel.module.css";

const defaultMessages = [
  "Review your recent salary split and allocation activity.",
  "Check your Wallet balances and savings goals.",
  "Keep your salary plan up to date as your goals change.",
];

export function DashboardBannerCarousel({
  messages,
}: {
  messages: string[];
}) {
  const carouselMessages =
    messages.length > 0 ? messages : defaultMessages;
  const [activeMessageIndex, setActiveMessageIndex] = useState(0);
  const visibleMessageIndex = activeMessageIndex % carouselMessages.length;
  const [isPaused, setIsPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    const motionPreference = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );
    const updateMotionPreference = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches);
    };

    setPrefersReducedMotion(motionPreference.matches);
    motionPreference.addEventListener("change", updateMotionPreference);
    return () =>
      motionPreference.removeEventListener("change", updateMotionPreference);
  }, []);

  useEffect(() => {
    if (isPaused || prefersReducedMotion) return;

    const interval = window.setInterval(() => {
      setActiveMessageIndex(
        (current) => (current + 1) % carouselMessages.length,
      );
    }, 5200);

    return () => window.clearInterval(interval);
  }, [carouselMessages.length, isPaused, prefersReducedMotion]);

  useEffect(() => {
    setActiveMessageIndex(0);
  }, [messages.length]);

  return (
    <div
      aria-label="Dashboard message carousel"
      aria-roledescription="carousel"
      className={styles.carousel}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setIsPaused(false);
        }
      }}
      onFocusCapture={() => setIsPaused(true)}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      role="region"
    >
      <div className={styles.card}>
        <header className={styles.cardHeader}>
          <span className={styles.cardLabel}>
            <Image
              alt=""
              height={12}
              src={assets.kycNotificationIcon}
              width={12}
            />
            Notification
          </span>
          <a className={styles.viewLink} href="/transactions">
            View <span aria-hidden="true">›</span>
          </a>
        </header>
        <p aria-live="off" className={styles.message} key={visibleMessageIndex}>
          {carouselMessages[visibleMessageIndex]}
        </p>
        <div aria-label="Notification pages" className={styles.pagination}>
          {carouselMessages.map((message, index) => (
            <button
              aria-label={`Show notification ${index + 1}`}
              aria-pressed={visibleMessageIndex === index}
              className={
                visibleMessageIndex === index
                  ? styles.paginationActive
                  : styles.paginationItem
              }
              key={`${index}-${message}`}
              onClick={() => setActiveMessageIndex(index)}
              type="button"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
