import { clsx } from "clsx";
import type { ButtonHTMLAttributes, ReactNode } from "react";

function Spinner() {
  return <span className="btn-spinner" aria-hidden />;
}

export function SubmitButton({
  pending,
  children,
  className,
  idleLabel,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  pending: boolean;
  children: ReactNode;
  idleLabel?: string;
}) {
  return (
    <button
      type="submit"
      disabled={pending || props.disabled}
      aria-busy={pending}
      className={clsx(
        "inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--brand)] px-4 py-2 text-white disabled:cursor-wait disabled:opacity-70",
        className,
      )}
      {...props}
    >
      {pending && <Spinner />}
      {pending ? "שומר…" : children}
    </button>
  );
}

export function BusyButton({
  pending,
  children,
  className,
  pendingLabel = "שומר…",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  pending: boolean;
  children: ReactNode;
  pendingLabel?: string;
}) {
  return (
    <button
      type="button"
      disabled={pending || props.disabled}
      aria-busy={pending}
      className={clsx(
        "inline-flex items-center justify-center gap-2 disabled:cursor-wait disabled:opacity-70",
        className,
      )}
      {...props}
    >
      {pending && <Spinner />}
      {pending ? pendingLabel : children}
    </button>
  );
}

export function ActionNotice({ notice, error }: { notice?: string; error?: string }) {
  if (error) {
    return (
      <p role="alert" className="text-sm text-[var(--danger)]">
        {error}
      </p>
    );
  }
  if (notice) {
    return (
      <p role="status" aria-live="polite" className="text-sm text-[var(--ok)]">
        {notice}
      </p>
    );
  }
  return null;
}
