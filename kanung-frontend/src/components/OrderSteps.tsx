import { formatDateTime, orderSteps, type StepOrder } from "../lib/orders.ts";
import { useT } from "../i18n/index.tsx";

/** Placed, confirmed, packed, shipped, delivered: a bar per step, filled when reached, with its time. */
export function OrderSteps({ order, className = "" }: { order: StepOrder; className?: string }) {
  const { t } = useT();
  const steps = orderSteps(order);
  if (!steps) return null;
  return (
    <ol aria-label={t("Order progress")} className={`grid gap-3 sm:grid-cols-5 sm:gap-2 ${className}`}>
      {steps.map((step, i) => (
        <li key={step.label} aria-current={step.done && !steps[i + 1]?.done ? "step" : undefined} className="flex gap-3 sm:flex-col sm:gap-2">
          <span aria-hidden="true" className={`w-1 shrink-0 rounded-full sm:h-1 sm:w-auto ${step.done ? "bg-shop-ink" : "bg-shop-line"}`} />
          <div className="min-w-0">
            <p className={`text-sm ${step.done ? "font-medium text-shop-ink" : "text-shop-muted"}`}>
              {t(step.label)}
              <span className="sr-only"> ({step.done ? t("done") : t("not yet")})</span>
            </p>
            {step.at && <p className="text-xs tabular-nums text-shop-muted">{formatDateTime(step.at)}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
