"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LockKeyhole, Save } from "lucide-react";
import axios from "axios";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageTitle } from "../../../components/page-title";
import { useSignOutMutation } from "../../auth/mutations/use-auth-mutations";
import {
  changeAdminPassword,
  getAdminProfile,
  updateAdminProfile,
} from "../api/admin-api";
import styles from "./admin.module.css";

const adminProfileQueryKey = ["admin", "profile"] as const;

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

export function AdminSettingsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const signOutMutation = useSignOutMutation();
  const profileQuery = useQuery({
    queryKey: adminProfileQueryKey,
    queryFn: getAdminProfile,
    retry: false,
  });
  const updateProfileMutation = useMutation({
    mutationFn: updateAdminProfile,
    onSuccess: (profile) =>
      queryClient.setQueryData(adminProfileQueryKey, profile),
  });
  const changePasswordMutation = useMutation({
    mutationFn: ({
      currentPassword,
      newPassword,
    }: {
      currentPassword: string;
      newPassword: string;
    }) => changeAdminPassword(currentPassword, newPassword),
  });

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [profileInitialized, setProfileInitialized] = useState(false);
  const [profileMessage, setProfileMessage] = useState("");
  const [profileError, setProfileError] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [signOutError, setSignOutError] = useState("");

  useEffect(() => {
    if (!profileQuery.data) {
      return;
    }

    const [first = "", ...rest] = profileQuery.data.name.trim().split(/\s+/);
    setFirstName(first);
    setLastName(rest.join(" "));
    setPhoneNumber(profileQuery.data.phoneNumber ?? "");
    setProfileInitialized(true);
  }, [profileQuery.data]);

  const saveProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setProfileMessage("");
    setProfileError("");
    const name = `${firstName.trim()} ${lastName.trim()}`.trim();
    if (!firstName.trim() || !lastName.trim()) {
      setProfileError("Enter both a first name and a last name.");
      return;
    }

    try {
      await updateProfileMutation.mutateAsync({
        name,
        phoneNumber: phoneNumber.trim() || null,
      });
      setProfileMessage("Your profile details have been saved.");
    } catch (error) {
      setProfileError(getErrorMessage(error, "Could not save your profile."));
    }
  };

  const savePassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPasswordMessage("");
    setPasswordError("");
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
        getErrorMessage(error, "Could not update your password."),
      );
    }
  };

  const signOut = async () => {
    setSignOutError("");
    try {
      await signOutMutation.mutateAsync();
      router.replace("/admin/login");
    } catch {
      setSignOutError("Could not sign out. Please try again.");
    }
  };

  const profileName = profileQuery.data?.name.trim() ?? "";
  const profileInitials =
    profileName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] ?? "")
      .join("")
      .toUpperCase() || "A";
  const profileHasChanges = Boolean(
    profileInitialized &&
      profileQuery.data &&
      (`${firstName.trim()} ${lastName.trim()}`.trim() !==
        profileQuery.data.name ||
        (phoneNumber.trim() || null) !== profileQuery.data.phoneNumber),
  );

  return (
    <>
      <header className={styles.settingsPageHeading}>
        <PageTitle>Setting</PageTitle>
        <nav className={styles.settingsBreadcrumb} aria-label="Breadcrumb">
          <Link href="/admin">Dashboard</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">Setting</span>
        </nav>
      </header>

      {profileQuery.isLoading ? (
        <div className={styles.settingsStateMessage}>
          Loading account settings...
        </div>
      ) : profileQuery.error || !profileQuery.data ? (
        <div className={styles.settingsStateMessage} role="alert">
          Could not load your profile. Refresh the page to try again.
        </div>
      ) : (
        <div className={styles.settingsWorkspace}>
          <aside className={styles.settingsProfileCard}>
            <div className={styles.settingsProfileIdentity}>
              <div className={styles.settingsProfileAvatar} aria-hidden="true">
                {profileInitials}
              </div>
              <div className={styles.settingsProfileName}>
                <h2>{profileQuery.data.name}</h2>
                <p>Administrator</p>
              </div>
            </div>

            <dl className={styles.settingsProfileMeta}>
              <div>
                <dt>Account ID:</dt>
                <dd>{profileQuery.data.email}</dd>
              </div>
              <div>
                <dt>Phone:</dt>
                <dd>{phoneNumber || "Not set"}</dd>
              </div>
            </dl>

            <button
              className={styles.settingsSignOut}
              type="button"
              onClick={() => void signOut()}
              disabled={signOutMutation.isPending}
            >
              {signOutMutation.isPending ? "Signing out..." : "Sign Out"}
            </button>
            {signOutError && (
              <p className={styles.settingsFeedbackError} role="alert">
                {signOutError}
              </p>
            )}
          </aside>

          <div className={styles.settingsForms}>
            <section
              className={styles.settingsSection}
              aria-labelledby="admin-personal-details"
            >
              <div className={styles.settingsSectionHeading}>
                <h2 id="admin-personal-details">Personal details</h2>
                {profileHasChanges && (
                  <button
                    className={styles.settingsSaveButton}
                    type="submit"
                    form="admin-profile-form"
                    disabled={updateProfileMutation.isPending}
                  >
                    <Save size={14} />
                    {updateProfileMutation.isPending
                      ? "Saving..."
                      : "Save changes"}
                  </button>
                )}
              </div>
              <form
                id="admin-profile-form"
                className={styles.settingsFormCard}
                onSubmit={(event) => void saveProfile(event)}
              >
                <div className={styles.settingsFormGrid}>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>First name</span>
                    <input
                      className={`${styles.input} ${styles.settingsInput}`}
                      value={firstName}
                      onChange={(event) => setFirstName(event.target.value)}
                      autoComplete="given-name"
                      required
                    />
                  </label>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Last name</span>
                    <input
                      className={`${styles.input} ${styles.settingsInput}`}
                      value={lastName}
                      onChange={(event) => setLastName(event.target.value)}
                      autoComplete="family-name"
                      required
                    />
                  </label>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Email address</span>
                    <input
                      className={`${styles.input} ${styles.settingsInput}`}
                      type="email"
                      value={profileQuery.data.email}
                      readOnly
                    />
                  </label>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Phone Number</span>
                    <input
                      className={`${styles.input} ${styles.settingsInput}`}
                      type="tel"
                      value={phoneNumber}
                      onChange={(event) => setPhoneNumber(event.target.value)}
                      autoComplete="tel"
                    />
                  </label>
                </div>
                {profileError && (
                  <p className={styles.settingsFeedbackError} role="alert">
                    {profileError}
                  </p>
                )}
                {profileMessage && (
                  <p className={styles.settingsFeedbackSuccess} role="status">
                    {profileMessage}
                  </p>
                )}
              </form>
            </section>

            <section
              className={`${styles.settingsSection} ${styles.settingsSecuritySection}`}
              aria-labelledby="admin-security"
            >
              <div className={styles.settingsSectionHeading}>
                <h2 id="admin-security">Security</h2>
              </div>
              <div className={styles.settingsSecurityCard}>
                <div className={styles.settingsPasswordHeading}>
                  <h3>Password</h3>
                  <p>
                    At least 12 characters, including uppercase, lowercase, a
                    number, and a symbol.
                  </p>
                </div>
                <form
                  className={styles.settingsPasswordForm}
                  onSubmit={(event) => void savePassword(event)}
                >
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Current Password</span>
                    <input
                      className={`${styles.input} ${styles.settingsInput}`}
                      type="password"
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(event) =>
                        setCurrentPassword(event.target.value)
                      }
                      required
                    />
                  </label>
                  <div className={styles.settingsPasswordGrid}>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>New Password</span>
                      <input
                        className={`${styles.input} ${styles.settingsInput}`}
                        type="password"
                        autoComplete="new-password"
                        value={newPassword}
                        onChange={(event) => setNewPassword(event.target.value)}
                        minLength={12}
                        required
                      />
                    </label>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>
                        Confirm New Password
                      </span>
                      <input
                        className={`${styles.input} ${styles.settingsInput}`}
                        type="password"
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(event) =>
                          setConfirmPassword(event.target.value)
                        }
                        minLength={12}
                        required
                      />
                    </label>
                  </div>
                  {passwordError && (
                    <p className={styles.settingsFeedbackError} role="alert">
                      {passwordError}
                    </p>
                  )}
                  {passwordMessage && (
                    <p
                      className={styles.settingsFeedbackSuccess}
                      role="status"
                    >
                      {passwordMessage}
                    </p>
                  )}
                  <div className={styles.settingsPasswordActions}>
                    <button
                      className={styles.settingsPasswordButton}
                      type="submit"
                      disabled={changePasswordMutation.isPending}
                    >
                      <LockKeyhole size={13} />
                      {changePasswordMutation.isPending
                        ? "Changing..."
                        : "Change password"}
                    </button>
                  </div>
                </form>
              </div>
            </section>
          </div>
        </div>
      )}
    </>
  );
}
