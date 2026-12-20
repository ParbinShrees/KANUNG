import { cloneElement, isValidElement, useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactElement, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { Link, type LinkProps } from "react-router-dom";
import { buttonClass, inputClass, noticeClass, type ButtonVariant, type Tone } from "../lib/ui.ts";

// Shared building blocks for the shop and the back office. Colours come from the shop-* tokens (see lib/ui.ts).

interface ButtonLook {
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
}

export function Button({ variant, size, className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & ButtonLook) {
  return <button {...rest} className={`${buttonClass(variant, size)} ${className}`} />;
}

export function ButtonLink({ variant, size, className = "", ...rest }: LinkProps & ButtonLook) {
  return <Link {...rest} className={`${buttonClass(variant, size)} ${className}`} />;
}

export function PageHeader({ title, description, actions, eyebrow }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1 text-sm text-shop-muted">{eyebrow}</div>}
        <h1 className="font-display text-2xl font-medium leading-tight text-shop-ink sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-shop-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, actions, children, className = "", labelledBy }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; labelledBy?: string }) {
  return (
    <section aria-labelledby={labelledBy} className={`rounded-xl border border-shop-line bg-white p-5 ${className}`}>
      {(title || actions) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-base font-medium text-shop-ink">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

/** Label, hint and error around one input; wires id, aria-invalid and aria-describedby onto the child. */
export function Field({ label, hint, error, children, className = "" }: { label: ReactNode; hint?: ReactNode; error?: string | null; children: ReactElement<{ id?: string }>; className?: string }) {
  const auto = useId();
  const id = (isValidElement(children) && children.props.id) || auto;
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium text-shop-ink">
        {label}
      </label>
      {cloneElement(children as ReactElement<Record<string, unknown>>, { id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy })}
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-shop-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

export const Input = ({ className = "", ...rest }: InputHTMLAttributes<HTMLInputElement>) => <input {...rest} className={`${inputClass} ${className}`} />;
export const Select = ({ className = "", ...rest }: SelectHTMLAttributes<HTMLSelectElement>) => <select {...rest} className={`${inputClass} ${className}`} />;
export const Textarea = ({ className = "", ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...rest} className={`${inputClass} ${className}`} />;

/** Errors are announced right away (role alert); other notices politely (role status). */
export function Notice({ tone = "info", children, className = "" }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`${noticeClass(tone)} ${className}`}>
      {children}
    </div>
  );
}

const BADGE = {
  neutral: "bg-shop-panel text-shop-ink",
  good: "bg-emerald-50 text-emerald-800",
  wait: "bg-amber-50 text-amber-800",
  bad: "bg-red-50 text-red-800",
};

export function Badge({ tone = "neutral", children }: { tone?: keyof typeof BADGE; children: ReactNode }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${BADGE[tone]}`}>{children}</span>;
}

export function EmptyState({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-shop-line px-6 py-10 text-center">
      <p className="text-sm font-medium text-shop-ink">{title}</p>
      {children && <div className="mt-2 text-sm text-shop-muted">{children}</div>}
    </div>
  );
}

/** A bordered table that scrolls sideways on phones. Pages keep their own cells; this adds the frame and edges. */
export function Table({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`relative overflow-x-auto rounded-xl border border-shop-line bg-white ${className}`}>
      <table className="w-full text-left text-sm [&_tbody_tr:last-child]:border-b-0 [&_td:first-child]:pl-4 [&_td:last-child]:pr-4 [&_th:first-child]:pl-4 [&_th:last-child]:pr-4 [&_thead]:bg-shop-bg [&_thead_th]:whitespace-nowrap">
        {children}
      </table>
    </div>
  );
}
