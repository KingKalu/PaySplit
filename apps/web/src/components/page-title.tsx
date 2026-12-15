import type { ComponentPropsWithoutRef } from "react";
import styles from "./page-title.module.css";

type PageTitleProps = ComponentPropsWithoutRef<"h1">;

export function PageTitle({ className, ...props }: PageTitleProps) {
  return (
    <h1
      {...props}
      className={[styles.title, className].filter(Boolean).join(" ")}
    />
  );
}
