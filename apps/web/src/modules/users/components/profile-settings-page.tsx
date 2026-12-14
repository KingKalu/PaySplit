"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import axios from "axios";
import Link from "next/link";
import {
  BadgeCheck,
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  ChevronRight,
  Copy,
  CreditCard,
  LockKeyhole,
  Mail,
  ShieldCheck,
  UserRound,
  WalletCards,
} from "lucide-react";
import { PageTitle } from "../../../components/page-title";
import { changePassword } from "../../auth/api/auth-api";
import { useCurrentUserQuery } from "../../auth/queries/use-current-user-query";
import { useSalaryAccountsQuery } from "../../salary-accounts/queries/use-salary-accounts-query";
import { useWalletsQuery } from "../../wallets/queries/use-wallets-query";
import { DestinationsNavigation } from "../../destinations/components/destinations-navigation";
import { useUpdateProfileMutation } from "../mutations/use-update-profile-mutation";
import { useProfileQuery } from "../queries/use-profile-query";
import styles from "./profile-settings-page.module.css";

type NotificationChannel = "PUSH" | "SMS" | "EMAIL";

const formatMoney = (value: string | number) => {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? new Intl.NumberFormat("en-NG", {
        style: "currency",
        currency: "NGN",
        maximumFractionDigits: 0,
      }).format(amount)
    : "—";
};

const getErrorMessage = (error: unknown, fallback: string) => {
  if (
    !axios.isAxiosError<{ error?: { message?: string }; message?: string }>(
      error,
    )
  ) {
    return fallback;
  }

  return (
    error.response?.data?.error?.message ??
    error.response?.data?.message ??
    fallback
  );
};

const formatMemberSince = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat("en-NG", {
        month: "long",
        year: "numeric",
      }).format(date);
};

const formatAccountStatus = (status: string) =>
  status.charAt(0) + status.slice(1).toLowerCase();

export function ProfileSettingsPage() {
  const currentUser = useCurrentUserQuery();
  const isSignedIn = Boolean(currentUser.data);
  const profileQuery = useProfileQuery(isSignedIn);
  const salaryAccounts = useSalaryAccountsQuery(isSignedIn);
  const wallets = useWalletsQuery(isSignedIn);
  const updateProfileMutation = useUpdateProfileMutation();
  const changePasswordMutation = useMutation({
    mutationFn: ({
      currentPassword,
      newPassword,
    }: {
      currentPassword: string;
      newPassword: string;
    }) => changePassword(currentPassword, newPassword),
  });

  const searchRef = useRef<HTMLInputElement>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [salaryEmployer, setSalaryEmployer] = useState("");
  const [monthlySalaryAmount, setMonthlySalaryAmount] = useState("");
  const [expectedSalaryDay, setExpectedSalaryDay] = useState("");
  const [profileError, setProfileError] = useState("");
  const [profileMessage, setProfileMessage] = useState("");
  const [salaryError, setSalaryError] = useState("");
  const [salaryMessage, setSalaryMessage] = useState("");
  const [accountMessage, setAccountMessage] = useState("");
  const [notificationChannel, setNotificationChannel] =
    useState<NotificationChannel>("EMAIL");
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [settingsSearch, setSettingsSearch] = useState("");

  useEffect(() => {
    if (!profileQuery.data) return;

    const [first = "", ...rest] = profileQuery.data.name.trim().split(/\s+/);
    setFirstName(first);
    setLastName(rest.join(" "));
    setPhoneNumber(profileQuery.data.phoneNumber ?? "");
    setSalaryEmployer(profileQuery.data.salaryEmployer ?? "");
    setMonthlySalaryAmount(profileQuery.data.monthlySalaryAmount ?? "");
    setExpectedSalaryDay(
      profileQuery.data.expectedSalaryDay
        ? String(profileQuery.data.expectedSalaryDay)
        : "",
    );
  }, [profileQuery.data]);

  useEffect(() => {
    if (showSearch) searchRef.current?.focus();
  }, [showSearch]);

  const savePersonalDetails = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    setProfileError("");
    setProfileMessage("");

    const name = `${firstName.trim()} ${lastName.trim()}`.trim();
    if (!firstName.trim() || !lastName.trim()) {
      setProfileError("Enter both a first name and a last name.");
      return;
    }
    if (name.length > 100) {
      setProfileError("Your full name must be 100 characters or fewer.");
      return;
    }

    try {
      await updateProfileMutation.mutateAsync({
        name,
        phoneNumber: phoneNumber.trim() || null,
      });
      setProfileMessage("Your personal details have been saved.");
    } catch (error) {
      setProfileError(
        getErrorMessage(error, "We couldn’t save your personal details."),
      );
    }
  };

  const saveSalaryDetails = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSalaryError("");
    setSalaryMessage("");

    const salaryAmount = monthlySalaryAmount.trim();
    if (
      salaryAmount &&
      (!/^\d{1,17}(?:\.\d{1,2})?$/.test(salaryAmount) ||
        Number(salaryAmount) <= 0)
    ) {
      setSalaryError("Enter a valid monthly salary amount.");
      return;
    }

    try {
      await updateProfileMutation.mutateAsync({
        salaryEmployer: salaryEmployer.trim() || null,
        monthlySalaryAmount: salaryAmount || null,
        expectedSalaryDay: expectedSalaryDay ? Number(expectedSalaryDay) : null,
      });
      setSalaryMessage("Your salary details have been saved.");
    } catch (error) {
      setSalaryError(
        getErrorMessage(error, "We couldn’t save your salary details."),
      );
    }
  };

  const savePassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPasswordError("");
    setPasswordMessage("");

    if (newPassword !== confirmPassword) {
      setPasswordError("The new password and confirmation do not match.");
      return;
    }
    if (newPassword.length < 12) {
      setPasswordError("Your new password must be at least 12 characters.");
      return;
    }

    try {
      await changePasswordMutation.mutateAsync({
        currentPassword,
        newPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMessage("Your password has been updated.");
    } catch (error) {
      setPasswordError(
        getErrorMessage(error, "We couldn’t update your password."),
      );
    }
  };

  const copyAccountNumber = async (accountNumber: string) => {
    setAccountMessage("");
    if (!navigator.clipboard?.writeText) {
      setAccountMessage("Copy isn’t available in this browser.");
      return;
    }

    try {
      await navigator.clipboard.writeText(accountNumber);
      setAccountMessage("Account number copied.");
    } catch {
      setAccountMessage("We couldn’t copy the account number.");
    }
  };

  const account =
    salaryAccounts.data?.find(
      (salaryAccount) => salaryAccount.provisioningStatus === "ACTIVE",
    ) ?? salaryAccounts.data?.[0];
  const accountIsActive = account?.provisioningStatus === "ACTIVE";
  const initials = (profileQuery.data?.name ?? currentUser.data?.name ?? "U")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  const normalizedSearch = settingsSearch.trim().toLowerCase();
  const matchesSearch = (content: string) =>
    !normalizedSearch || content.toLowerCase().includes(normalizedSearch);
  const showPersonal = matchesSearch(
    "personal details profile first name last name email address phone number",
  );
  const showSalary = matchesSearch(
    "salary income source employer monthly salary amount payday expected salary day",
  );
  const showNotifications = matchesSearch(
    "notifications push sms email security alerts monthly summaries",
  );
  const showSecurity = matchesSearch(
    "security password change password account",
  );
  const hasSearchResults =
    showPersonal || showSalary || showNotifications || showSecurity;

  if (currentUser.isPending) {
    return <main className={styles.state}>Checking your account…</main>;
  }

  if (currentUser.isError) {
    return (
      <main className={styles.state}>
        <p>We couldn’t load your account. Please try again.</p>
        <button type="button" onClick={() => void currentUser.refetch()}>
          Try again
        </button>
      </main>
    );
  }

  if (!currentUser.data) {
    return (
      <main className={styles.state}>
        <p>Sign in to manage your profile and settings.</p>
        <Link href="/">Go to PaySplit</Link>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <DestinationsNavigation
        activeItem="settings"
        onSearch={() => setShowSearch(true)}
        userName={profileQuery.data?.name ?? currentUser.data.name}
      />
      <div className={styles.content}>
        <div className={styles.breadcrumbs}>
          <Link href="/dashboard">Dashboard</Link>
          <ChevronRight aria-hidden="true" size={14} />
          <span>Profile &amp; Settings</span>
        </div>
        <div className={styles.heading}>
          <div>
            <p className={styles.eyebrow}>Your account</p>
            <PageTitle>Profile &amp; Settings</PageTitle>
            <p>
              Manage your personal information, salary details, and security.
            </p>
          </div>
          {profileQuery.data && (
            <div className={styles.verifiedBadge}>
              <BadgeCheck aria-hidden="true" size={15} />
              {profileQuery.data.emailVerified
                ? "Email verified"
                : "Verify your email"}
            </div>
          )}
        </div>

        {showSearch && (
          <div className={styles.searchPanel}>
            <label htmlFor="settings-search">Search settings</label>
            <input
              id="settings-search"
              onChange={(event) => setSettingsSearch(event.target.value)}
              placeholder="Try “phone”, “salary”, or “password”"
              ref={searchRef}
              type="search"
              value={settingsSearch}
            />
            <button
              aria-label="Close settings search"
              onClick={() => {
                setShowSearch(false);
                setSettingsSearch("");
              }}
              type="button"
            >
              Close
            </button>
          </div>
        )}

        {profileQuery.isPending ? (
          <div className={styles.state}>Loading your profile…</div>
        ) : profileQuery.isError || !profileQuery.data ? (
          <div className={styles.state} role="alert">
            <p>We couldn’t load your profile. Please try again.</p>
            <button type="button" onClick={() => void profileQuery.refetch()}>
              Try again
            </button>
          </div>
        ) : (
          <div className={styles.layout}>
            <aside className={styles.sidebar}>
              <section className={`${styles.card} ${styles.profileCard}`}>
                <div className={styles.profileIdentity}>
                  <div
                    className={styles.avatar}
                    aria-label={`${initials} profile initials`}
                  >
                    {initials}
                  </div>
                  <div>
                    <h2>{profileQuery.data.name}</h2>
                    <p>PaySplit member</p>
                  </div>
                </div>
                <div className={styles.profileMeta}>
                  <div>
                    <span>Account ID</span>
                    <strong>
                      {profileQuery.data.id.slice(0, 8).toUpperCase()}
                    </strong>
                  </div>
                  <div>
                    <span>Member since</span>
                    <strong>
                      {formatMemberSince(profileQuery.data.createdAt)}
                    </strong>
                  </div>
                </div>
                <button
                  className={styles.photoButton}
                  disabled
                  title="Profile photo updates aren’t available yet."
                  type="button"
                >
                  Change profile photo
                </button>
                <p className={styles.photoHint}>
                  Photo updates aren’t available yet.
                </p>
              </section>

              <section className={styles.card}>
                <div className={styles.cardHeading}>
                  <h2>Account details</h2>
                  {accountIsActive && (
                    <span className={styles.statusActive}>Active</span>
                  )}
                </div>
                {salaryAccounts.isPending ? (
                  <p className={styles.mutedText}>Loading account details…</p>
                ) : salaryAccounts.isError ? (
                  <div className={styles.inlineError} role="alert">
                    <p>We couldn’t load your salary account.</p>
                    <button
                      type="button"
                      onClick={() => void salaryAccounts.refetch()}
                    >
                      Try again
                    </button>
                  </div>
                ) : accountIsActive && account ? (
                  <>
                    <div className={styles.accountNumberRow}>
                      <div>
                        <span>Account number</span>
                        <strong>{account.accountNumber}</strong>
                      </div>
                      <button
                        aria-label="Copy salary account number"
                        className={styles.copyButton}
                        onClick={() =>
                          void copyAccountNumber(account.accountNumber)
                        }
                        type="button"
                      >
                        <Copy aria-hidden="true" size={17} />
                      </button>
                    </div>
                    <dl className={styles.accountDetails}>
                      <div>
                        <dt>Account name</dt>
                        <dd>{profileQuery.data.name}</dd>
                      </div>
                      <div>
                        <dt>Bank name</dt>
                        <dd>{account.bankName}</dd>
                      </div>
                    </dl>
                    {accountMessage && (
                      <p className={styles.inlineStatus} role="status">
                        {accountMessage}
                      </p>
                    )}
                  </>
                ) : account ? (
                  <div className={styles.accountEmpty}>
                    <CreditCard aria-hidden="true" size={18} />
                    <p>
                      Your salary account is{" "}
                      {formatAccountStatus(account.provisioningStatus)}.
                    </p>
                    <Link href="/kyc">View verification status</Link>
                  </div>
                ) : (
                  <div className={styles.accountEmpty}>
                    <CreditCard aria-hidden="true" size={18} />
                    <p>No salary account has been set up yet.</p>
                    <Link href="/kyc">Continue verification</Link>
                  </div>
                )}
              </section>

              <section className={styles.card}>
                <div className={styles.cardHeading}>
                  <h2>Wallets</h2>
                  <Link href="/destinations">View all</Link>
                </div>
                {wallets.isPending ? (
                  <p className={styles.mutedText}>Loading wallets…</p>
                ) : wallets.isError ? (
                  <div className={styles.inlineError} role="alert">
                    <p>We couldn’t load your Wallets.</p>
                    <button
                      type="button"
                      onClick={() => void wallets.refetch()}
                    >
                      Try again
                    </button>
                  </div>
                ) : wallets.data?.length ? (
                  <div className={styles.walletList}>
                    {wallets.data.slice(0, 3).map((wallet, index) => (
                      <Link
                        className={`${styles.walletItem} ${styles[`walletTone${index + 1}`]}`}
                        href={`/destinations/${encodeURIComponent(wallet.id)}`}
                        key={wallet.id}
                      >
                        <span className={styles.walletIcon}>
                          <WalletCards aria-hidden="true" size={16} />
                        </span>
                        <span className={styles.walletName}>
                          <strong>{wallet.name}</strong>
                          <small>
                            {wallet.category.charAt(0) +
                              wallet.category.slice(1).toLowerCase()}
                          </small>
                        </span>
                        <strong className={styles.walletBalance}>
                          {formatMoney(wallet.balance)}
                        </strong>
                        <ChevronRight aria-hidden="true" size={15} />
                      </Link>
                    ))}
                  </div>
                ) : (
                  <div className={styles.emptyWallets}>
                    <p>You haven’t created any Wallets yet.</p>
                    <Link href="/destinations">Create a Wallet</Link>
                  </div>
                )}
              </section>

              <section className={`${styles.card} ${styles.helpCard}`}>
                <span className={styles.helpIcon}>
                  <Mail aria-hidden="true" size={16} />
                </span>
                <h2>Here to help</h2>
                <p>
                  Keep an eye on your account setup and verification status.
                </p>
                <Link href="/kyc">Check verification</Link>
              </section>
            </aside>

            <div className={styles.settings}>
              {!hasSearchResults && (
                <div className={styles.emptySearch}>
                  No settings match “{settingsSearch}”.
                </div>
              )}

              {showPersonal && (
                <section className={styles.card} id="personal-details">
                  <div className={styles.sectionHeading}>
                    <div className={styles.sectionIcon}>
                      <UserRound aria-hidden="true" size={17} />
                    </div>
                    <div>
                      <h2>Personal details</h2>
                      <p>Keep your account information up to date.</p>
                    </div>
                  </div>
                  <form onSubmit={(event) => void savePersonalDetails(event)}>
                    <div className={styles.formGrid}>
                      <label className={styles.field}>
                        <span>First name</span>
                        <input
                          autoComplete="given-name"
                          onChange={(event) => setFirstName(event.target.value)}
                          required
                          value={firstName}
                        />
                      </label>
                      <label className={styles.field}>
                        <span>Last name</span>
                        <input
                          autoComplete="family-name"
                          onChange={(event) => setLastName(event.target.value)}
                          required
                          value={lastName}
                        />
                      </label>
                      <label className={styles.field}>
                        <span>Email address</span>
                        <input
                          autoComplete="email"
                          readOnly
                          value={profileQuery.data.email}
                        />
                      </label>
                      <label className={styles.field}>
                        <span>Phone number</span>
                        <input
                          autoComplete="tel"
                          onChange={(event) =>
                            setPhoneNumber(event.target.value)
                          }
                          type="tel"
                          value={phoneNumber}
                        />
                      </label>
                    </div>
                    {profileError && (
                      <p className={styles.errorMessage} role="alert">
                        {profileError}
                      </p>
                    )}
                    {profileMessage && (
                      <p className={styles.successMessage} role="status">
                        <Check aria-hidden="true" size={14} />
                        {profileMessage}
                      </p>
                    )}
                    <div className={styles.formFooter}>
                      <span className={styles.formHint}>
                        Email address changes aren’t available here.
                      </span>
                      <button
                        className={styles.primaryButton}
                        disabled={updateProfileMutation.isPending}
                        type="submit"
                      >
                        {updateProfileMutation.isPending
                          ? "Saving…"
                          : "Save personal details"}
                      </button>
                    </div>
                  </form>
                </section>
              )}

              {showSalary && (
                <section className={styles.card} id="salary-details">
                  <div className={styles.sectionHeading}>
                    <div className={styles.sectionIcon}>
                      <BriefcaseBusiness aria-hidden="true" size={17} />
                    </div>
                    <div>
                      <h2>Salary income source</h2>
                      <p>
                        Set your monthly salary details and expected payday.
                      </p>
                    </div>
                  </div>
                  <form onSubmit={(event) => void saveSalaryDetails(event)}>
                    <div className={styles.formGrid}>
                      <label className={`${styles.field} ${styles.fullField}`}>
                        <span>Employer</span>
                        <input
                          autoComplete="organization"
                          onChange={(event) =>
                            setSalaryEmployer(event.target.value)
                          }
                          placeholder="Your employer"
                          value={salaryEmployer}
                        />
                      </label>
                      <label className={styles.field}>
                        <span>Monthly salary amount</span>
                        <div className={styles.amountInput}>
                          <span>NGN</span>
                          <input
                            inputMode="decimal"
                            onChange={(event) =>
                              setMonthlySalaryAmount(event.target.value)
                            }
                            placeholder="0.00"
                            value={monthlySalaryAmount}
                          />
                        </div>
                      </label>
                      <label className={styles.field}>
                        <span>Expected payday</span>
                        <div className={styles.selectWrap}>
                          <CalendarDays aria-hidden="true" size={15} />
                          <select
                            onChange={(event) =>
                              setExpectedSalaryDay(event.target.value)
                            }
                            value={expectedSalaryDay}
                          >
                            <option value="">Select day of month</option>
                            {Array.from(
                              { length: 31 },
                              (_, index) => index + 1,
                            ).map((day) => (
                              <option key={day} value={day}>
                                {day}
                                {day % 100 >= 11 && day % 100 <= 13
                                  ? "th"
                                  : ({ 1: "st", 2: "nd", 3: "rd" }[day % 10] ??
                                    "th")}
                              </option>
                            ))}
                          </select>
                        </div>
                      </label>
                    </div>
                    {salaryError && (
                      <p className={styles.errorMessage} role="alert">
                        {salaryError}
                      </p>
                    )}
                    {salaryMessage && (
                      <p className={styles.successMessage} role="status">
                        <Check aria-hidden="true" size={14} />
                        {salaryMessage}
                      </p>
                    )}
                    <div className={styles.formFooter}>
                      <span className={styles.formHint}>
                        Payday is an estimate; it never triggers a split by
                        itself.
                      </span>
                      <button
                        className={styles.primaryButton}
                        disabled={updateProfileMutation.isPending}
                        type="submit"
                      >
                        {updateProfileMutation.isPending
                          ? "Saving…"
                          : "Save salary details"}
                      </button>
                    </div>
                  </form>
                </section>
              )}

              {showNotifications && (
                <section className={styles.card} id="notification-settings">
                  <div className={styles.sectionHeading}>
                    <div className={styles.sectionIcon}>
                      <ShieldCheck aria-hidden="true" size={17} />
                    </div>
                    <div>
                      <h2>Notifications</h2>
                      <p>Manage how you hear about account activity.</p>
                    </div>
                  </div>
                  <div
                    aria-label="Notification channels"
                    className={styles.channelTabs}
                    role="tablist"
                  >
                    {(
                      [
                        ["PUSH", "Push notifications"],
                        ["SMS", "SMS alerts"],
                        ["EMAIL", "Email notifications"],
                      ] as const
                    ).map(([channel, label]) => (
                      <button
                        aria-selected={notificationChannel === channel}
                        aria-controls="notification-panel"
                        className={
                          notificationChannel === channel
                            ? styles.channelActive
                            : ""
                        }
                        id={`channel-${channel.toLowerCase()}`}
                        key={channel}
                        onClick={() => setNotificationChannel(channel)}
                        role="tab"
                        type="button"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div
                    aria-labelledby={`channel-${notificationChannel.toLowerCase()}`}
                    className={styles.notificationPanel}
                    id="notification-panel"
                    role="tabpanel"
                  >
                    {notificationChannel === "EMAIL" ? (
                      <>
                        <p className={styles.notificationNotice}>
                          Essential security and service messages are always
                          delivered.
                        </p>
                        <div className={styles.preferenceRow}>
                          <div>
                            <strong>Account security notices</strong>
                            <span>Sign-in and important account changes</span>
                          </div>
                          <span className={styles.requiredLabel}>Required</span>
                        </div>
                        <div className={styles.preferenceRow}>
                          <div>
                            <strong>Salary payment confirmations</strong>
                            <span>Service messages about salary activity</span>
                          </div>
                          <span className={styles.requiredLabel}>Service</span>
                        </div>
                        <div className={styles.preferenceRow}>
                          <div>
                            <strong>Monthly split summaries</strong>
                            <span>
                              Optional preference controls are coming soon
                            </span>
                          </div>
                          <button
                            aria-checked={false}
                            aria-label="Monthly split summaries unavailable"
                            className={styles.toggle}
                            disabled
                            role="switch"
                            type="button"
                          >
                            <span />
                          </button>
                        </div>
                        <div className={styles.preferenceRow}>
                          <div>
                            <strong>Product and feature updates</strong>
                            <span>
                              Optional preference controls are coming soon
                            </span>
                          </div>
                          <button
                            aria-checked={false}
                            aria-label="Product and feature updates unavailable"
                            className={styles.toggle}
                            disabled
                            role="switch"
                            type="button"
                          >
                            <span />
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className={styles.channelUnavailable}>
                        <Bell aria-hidden="true" size={18} />
                        <div>
                          <strong>
                            {notificationChannel === "PUSH"
                              ? "Push notifications aren’t configured yet."
                              : "SMS alerts aren’t configured yet."}
                          </strong>
                          <p>
                            Account and security messages will continue through
                            supported service channels.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </section>
              )}

              {showSecurity && (
                <section className={styles.card} id="security-settings">
                  <div className={styles.sectionHeading}>
                    <div className={styles.sectionIcon}>
                      <LockKeyhole aria-hidden="true" size={17} />
                    </div>
                    <div>
                      <h2>Security</h2>
                      <p>Protect access to your PaySplit account.</p>
                    </div>
                  </div>
                  <div className={styles.passwordRow}>
                    <div>
                      <strong>Password</strong>
                      <span>
                        Update your password using your current password.
                      </span>
                    </div>
                    <button
                      aria-expanded={showPasswordForm}
                      className={styles.secondaryButton}
                      onClick={() => {
                        setShowPasswordForm((shown) => !shown);
                        setPasswordError("");
                      }}
                      type="button"
                    >
                      {showPasswordForm ? "Cancel" : "Change password"}
                    </button>
                  </div>
                  {showPasswordForm && (
                    <form
                      className={styles.passwordForm}
                      onSubmit={(event) => void savePassword(event)}
                    >
                      <label className={styles.field}>
                        <span>Current password</span>
                        <input
                          autoComplete="current-password"
                          onChange={(event) =>
                            setCurrentPassword(event.target.value)
                          }
                          required
                          type="password"
                          value={currentPassword}
                        />
                      </label>
                      <label className={styles.field}>
                        <span>New password</span>
                        <input
                          autoComplete="new-password"
                          minLength={12}
                          onChange={(event) =>
                            setNewPassword(event.target.value)
                          }
                          required
                          type="password"
                          value={newPassword}
                        />
                      </label>
                      <label className={styles.field}>
                        <span>Confirm new password</span>
                        <input
                          autoComplete="new-password"
                          minLength={12}
                          onChange={(event) =>
                            setConfirmPassword(event.target.value)
                          }
                          required
                          type="password"
                          value={confirmPassword}
                        />
                      </label>
                      {passwordError && (
                        <p className={styles.errorMessage} role="alert">
                          {passwordError}
                        </p>
                      )}
                      {passwordMessage && (
                        <p className={styles.successMessage} role="status">
                          <Check aria-hidden="true" size={14} />
                          {passwordMessage}
                        </p>
                      )}
                      <div className={styles.formFooter}>
                        <span className={styles.formHint}>
                          Use at least 12 characters.
                        </span>
                        <button
                          className={styles.primaryButton}
                          disabled={changePasswordMutation.isPending}
                          type="submit"
                        >
                          {changePasswordMutation.isPending
                            ? "Updating…"
                            : "Update password"}
                        </button>
                      </div>
                    </form>
                  )}
                </section>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
