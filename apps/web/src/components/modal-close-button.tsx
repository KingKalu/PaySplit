import styles from "./modal-close-button.module.css";

type ModalCloseButtonProps = {
  ariaLabel: string;
  disabled?: boolean;
  onClose: () => void;
};

export function ModalCloseButton({
  ariaLabel,
  disabled = false,
  onClose,
}: ModalCloseButtonProps) {
  return (
    <button
      aria-label={ariaLabel}
      className={styles.closeButton}
      disabled={disabled}
      onClick={onClose}
      type="button"
    >
      ×
    </button>
  );
}
