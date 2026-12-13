"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { assets } from "../../../config/assets";
import styles from "./kyc-page.module.css";

const MAX_SOURCE_FILE_SIZE = 12 * 1024 * 1024;
const MAX_ENCODED_IMAGE_LENGTH = 7_000_000;
const MAX_IMAGE_DIMENSION = 1280;

const compressImageFile = async (file: File): Promise<string> => {
  const objectUrl = URL.createObjectURL(file);

  try {
    const image = new window.Image();
    image.src = objectUrl;
    await image.decode();

    const scale = Math.min(
      1,
      MAX_IMAGE_DIMENSION / Math.max(image.naturalWidth, image.naturalHeight),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Unable to process this photo.");
    }

    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.78);
    if (dataUrl.length > MAX_ENCODED_IMAGE_LENGTH) {
      throw new Error("The photo is too large. Choose a smaller image.");
    }

    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
};

export function SelfieCapture({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (image: string | null) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState("");

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }

    return () => {
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [stream]);

  const startCamera = async () => {
    setCameraError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        "Camera access is not available here. Upload a selfie to continue.",
      );
      return;
    }

    try {
      const cameraStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: "user" },
      });
      setStream(cameraStream);
    } catch {
      setCameraError(
        "Camera access was unavailable or declined. Upload a selfie to continue.",
      );
    }
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError("The camera is not ready yet. Please try again.");
      return;
    }

    const scale = Math.min(
      1,
      MAX_IMAGE_DIMENSION / Math.max(video.videoWidth, video.videoHeight),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const context = canvas.getContext("2d");
    if (!context) {
      setCameraError("Unable to process the camera image. Please try again.");
      return;
    }

    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.78);
    if (dataUrl.length > MAX_ENCODED_IMAGE_LENGTH) {
      setCameraError("The photo is too large. Please take another selfie.");
      return;
    }

    onChange(dataUrl);
    setCameraError("");
    setStream(null);
  };

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) {
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setCameraError("Choose a JPEG, PNG or WebP image to continue.");
      return;
    }
    if (file.size > MAX_SOURCE_FILE_SIZE) {
      setCameraError("Choose an image smaller than 12 MB.");
      return;
    }

    try {
      const dataUrl = await compressImageFile(file);
      onChange(dataUrl);
      setCameraError("");
      setStream(null);
    } catch {
      setCameraError("We couldn’t process that photo. Try a different image.");
    }
  };

  return (
    <div className={styles.selfieCapture}>
      <div className={styles.cameraFrame}>
        {value ? (
          <Image
            src={value}
            alt="Selfie preview"
            fill
            unoptimized
            className={styles.capturedImage}
          />
        ) : stream ? (
          <video
            ref={videoRef}
            className={styles.cameraVideo}
            autoPlay
            playsInline
            muted
          />
        ) : (
          <div className={styles.cameraPlaceholder}>
            <span className={styles.cameraGlyph}>
              <Image
                src={assets.kycCameraIcon}
                alt=""
                width={26}
                height={26}
              />
            </span>
            <strong>Position your face in the frame</strong>
            <span>Use good lighting and remove anything covering your face.</span>
          </div>
        )}
        <span className={styles.faceGuide} aria-hidden="true" />
      </div>

      <div className={styles.cameraActions}>
        {value ? (
          <button
            className={styles.secondaryButton}
            type="button"
            onClick={() => onChange(null)}
          >
            Retake selfie
          </button>
        ) : stream ? (
          <button
            className={styles.primaryButton}
            type="button"
            onClick={capturePhoto}
          >
            Take photo
          </button>
        ) : (
          <button
            className={styles.primaryButton}
            type="button"
            onClick={() => void startCamera()}
          >
            Enable camera
          </button>
        )}

        <label className={styles.uploadButton}>
          Upload selfie
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="user"
            onChange={(event) => void handleFile(event)}
          />
        </label>
      </div>

      {cameraError && (
        <p className={styles.errorMessage} role="alert">
          {cameraError}
        </p>
      )}
    </div>
  );
}
