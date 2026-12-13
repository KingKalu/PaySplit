"use client";

import Image from "next/image";
import { useState, type ChangeEvent, type DragEvent } from "react";
import { assets } from "../../../config/assets";
import styles from "./kyc-page.module.css";

const MAX_FILE_SIZE = 2 * 1024 * 1024;

export function IdentityDocumentUpload({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (image: string | null) => void;
}) {
  const [error, setError] = useState("");

  const readFile = (file?: File) => {
    if (!file) {
      return;
    }
    if (!["image/jpeg", "image/png"].includes(file.type)) {
      setError("Choose a JPEG or PNG image.");
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setError("Choose an image smaller than 2 MB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        setError("We couldn’t read that document. Try another image.");
        return;
      }

      onChange(reader.result);
      setError("");
    };
    reader.onerror = () => {
      setError("We couldn’t read that document. Try another image.");
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    readFile(event.currentTarget.files?.[0]);
    event.currentTarget.value = "";
  };

  const handleDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    readFile(event.dataTransfer.files[0]);
  };

  return (
    <div className={styles.documentUpload}>
      {value ? (
        <div className={styles.uploadedDocument}>
          <Image
            src={value}
            alt="Uploaded identity document preview"
            width={64}
            height={48}
            unoptimized
          />
          <span>
            <strong>Document ready</strong>
            <small>Stored only while you complete verification.</small>
          </span>
          <button type="button" onClick={() => onChange(null)}>
            Remove
          </button>
        </div>
      ) : (
        <label
          className={styles.uploadDropzone}
          onDragOver={(event) => event.preventDefault()}
          onDrop={handleDrop}
        >
          <Image
            src={assets.kycUploadIcon}
            alt=""
            width={21}
            height={21}
          />
          <strong>Click to upload or drag and drop</strong>
          <small>PNG, JPG (up to 2 MB)</small>
          <input
            type="file"
            accept="image/png,image/jpeg"
            onChange={handleFileChange}
          />
        </label>
      )}
      {error && (
        <p className={styles.errorMessage} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
