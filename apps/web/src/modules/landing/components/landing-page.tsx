"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { assets } from "../../../config/assets";
import { AuthDialog, type AuthDialogView } from "../../auth/components/auth-dialog";
import { useSignOutMutation } from "../../auth/mutations/use-auth-mutations";
import { useCurrentUserQuery } from "../../auth/queries/use-current-user-query";
import styles from "../../../../app/page.module.css";

export function LandingPage() {
  const router = useRouter();
  const [authView, setAuthView] = useState<AuthDialogView | null>(null);
  const { data: user } = useCurrentUserQuery();
  const signOut = useSignOutMutation();
  const closeDialog = useCallback(() => setAuthView(null), []);

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <a className={styles.brand} href="/" aria-label="PaySplit home">
          <Image
            src={assets.brandMark}
            alt=""
            width={29}
            height={29}
            priority
          />
          <span>Paysplit</span>
        </a>

        <nav className={styles.navigation} aria-label="Main navigation">
          <a href="#about">About PaySplit</a>
          <a href="#blog">Blog</a>
          <a href="#contact">Contact</a>
        </nav>

        <div className={styles.accountActions}>
          {user ? (
            <>
              <span className={styles.userGreeting}>
                Hi, {user.name.trim().split(/\s+/)[0]}
              </span>
              <Link className={styles.loginButton} href="/dashboard">
                Dashboard
              </Link>
              <Link className={styles.loginButton} href="/kyc">
                Complete KYC
              </Link>
              <button
                type="button"
                className={styles.loginButton}
                onClick={() => signOut.mutate()}
                disabled={signOut.isPending}
              >
                {signOut.isPending ? "Signing out..." : "Sign out"}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className={styles.loginButton}
                onClick={() => setAuthView("sign-in")}
              >
                Login <span aria-hidden="true">→</span>
              </button>
              <button
                type="button"
                className={styles.startButton}
                onClick={() => setAuthView("sign-up")}
              >
                Get Started <span aria-hidden="true">→</span>
              </button>
            </>
          )}
        </div>
      </header>

      {signOut.error && (
        <p className={styles.signOutError} role="alert">
          Sign out failed. Please try again.
        </p>
      )}

      <section className={styles.hero} id="about">
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>Your salary. Your plan.</p>
          <h1>
            We automate
            <br />
            salary partitions
            <br />
            that ignite
            <br />
            financial clarity.
          </h1>
          <div className={styles.storeLinks} aria-label="PaySplit mobile apps">
            <div className={styles.storeBadge}>
              <Image
                src={assets.appStoreBadgeIcon}
                alt=""
                width={26}
                height={26}
              />
              <span>
                <small>Download on the</small>
                <strong>App Store</strong>
              </span>
            </div>
            <div className={styles.storeBadge}>
              <Image
                src={assets.googlePlayBadgeIcon}
                alt=""
                width={26}
                height={26}
              />
              <span>
                <small>Get it on</small>
                <strong>Google Play</strong>
              </span>
            </div>
          </div>
        </div>

        <div className={styles.heroArtwork}>
          <Image
            src={assets.dashboardPreview}
            alt="Preview of the PaySplit salary allocation dashboard"
            fill
            priority
            sizes="(max-width: 760px) 100vw, 65vw"
            className={styles.heroImage}
          />
        </div>
      </section>

      <div className={styles.footerNote}>
        <span id="blog">Product updates coming soon.</span>
        <span id="contact">Plan your salary with clarity.</span>
      </div>

      {authView && (
        <AuthDialog
          initialView={authView}
          onClose={closeDialog}
          onContinue={() => router.push("/kyc")}
          onGoToDashboard={() => router.push("/dashboard")}
          onSignInSuccess={() => router.push("/dashboard")}
        />
      )}
    </main>
  );
}
