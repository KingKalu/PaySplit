"use client";

import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { LockKeyhole, Save, UserRound } from "lucide-react";
import axios from "axios";
import { changePassword } from "../../auth/api/auth-api";
import { useProfileQuery } from "../../users/queries/use-profile-query";
import { useUpdateProfileMutation } from "../../users/mutations/use-update-profile-mutation";
import styles from "./admin.module.css";

const getErrorMessage = (error: unknown, fallback: string) => {
  if (!axios.isAxiosError<{ error?: { message?: string }; message?: string }>(error)) {
    return fallback;
  }

  return error.response?.data?.error?.message ??
    error.response?.data?.message ??
    fallback;
};

export function AdminSettingsPage() {
  const profileQuery = useProfileQuery();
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

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [profileMessage, setProfileMessage] = useState("");
  const [profileError, setProfileError] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordError, setPasswordError] = useState("");

  useEffect(() => {
    if (!profileQuery.data) {
      return;
    }

    const [first = "", ...rest] = profileQuery.data.name.trim().split(/\s+/);
    setFirstName(first);
    setLastName(rest.join(" "));
    setPhoneNumber(profileQuery.data.phoneNumber ?? "");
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
      setPasswordError(getErrorMessage(error, "Could not update your password."));
    }
  };

  return (
    <>
      <div className={styles.pageHeading}>
        <div>
          <div className={styles.pageEyebrow}>Administration</div>
          <h1 className={styles.pageTitle}>Settings</h1>
          <p className={styles.pageDescription}>
            Manage your administrator profile and account security.
          </p>
        </div>
      </div>

      {profileQuery.isLoading ? (
        <div className={styles.stateMessage}>Loading account settings...</div>
      ) : profileQuery.error || !profileQuery.data ? (
        <div className={styles.stateMessage}>
          Could not load your profile. Refresh the page to try again.
        </div>
      ) : (
        <div className={styles.userDetailGrid}>
          <section className={styles.detailCard}>
            <div className={styles.panelHeader}>
              <div>
                <h2><UserRound size={15} /> Personal information</h2>
                <p>Update the details associated with your admin account.</p>
              </div>
            </div>
            <form onSubmit={(event) => void saveProfile(event)}>
              <div className={styles.formGrid}>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>First name</span>
                  <input className={styles.input} value={firstName} onChange={(event) => setFirstName(event.target.value)} autoComplete="given-name" required />
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Last name</span>
                  <input className={styles.input} value={lastName} onChange={(event) => setLastName(event.target.value)} autoComplete="family-name" required />
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Email address</span>
                  <input className={styles.input} value={profileQuery.data.email} disabled readOnly />
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Phone number</span>
                  <input className={styles.input} type="tel" value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value)} autoComplete="tel" />
                </label>
              </div>
              {profileError && <p className={`${styles.alert} ${styles.alertError}`} role="alert">{profileError}</p>}
              {profileMessage && <p className={`${styles.alert} ${styles.alertSuccess}`} role="status">{profileMessage}</p>}
              <div className={styles.formActions}>
                <span className={styles.formHint}>Your email address is managed by the authentication provider.</span>
                <button className={styles.primaryButton} type="submit" disabled={updateProfileMutation.isPending}>
                  <Save size={14} />
                  {updateProfileMutation.isPending ? "Saving..." : "Save changes"}
                </button>
              </div>
            </form>
          </section>

          <section className={styles.detailCard}>
            <div className={styles.panelHeader}>
              <div>
                <h2><LockKeyhole size={15} /> Change password</h2>
                <p>Use a strong password that you do not use elsewhere.</p>
              </div>
            </div>
            <form className={styles.authForm} onSubmit={(event) => void savePassword(event)}>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Current password</span>
                <input className={styles.input} type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required />
              </label>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>New password</span>
                <input className={styles.input} type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} minLength={12} required />
              </label>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Confirm new password</span>
                <input className={styles.input} type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength={12} required />
              </label>
              {passwordError && <p className={`${styles.alert} ${styles.alertError}`} role="alert">{passwordError}</p>}
              {passwordMessage && <p className={`${styles.alert} ${styles.alertSuccess}`} role="status">{passwordMessage}</p>}
              <div className={styles.formActions}>
                <span className={styles.formHint}>At least 12 characters, including uppercase, lowercase, a number, and a symbol.</span>
                <button className={styles.primaryButton} type="submit" disabled={changePasswordMutation.isPending}>
                  <LockKeyhole size={14} />
                  {changePasswordMutation.isPending ? "Updating..." : "Update password"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
