import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { buttonClass, inputClass } from "../lib/ui.ts";
import { useT } from "../i18n/index.tsx";

/** Order number and phone, then the order page with its step line. */
export default function TrackOrderPage() {
  const { t } = useT();
  const navigate = useNavigate();
  const [number, setNumber] = useState("");
  const [phone, setPhone] = useState("");

  function open(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const orderNumber = number.trim().toUpperCase();
    if (orderNumber) navigate(`/order/${encodeURIComponent(orderNumber)}`, { state: { phone: phone.trim() } });
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-16">
      <h1 className="font-display text-3xl">{t("Track your order")}</h1>
      <p className="mt-2 max-w-prose text-shop-muted">{t("Enter the order number from your confirmation and the phone number you used at checkout.")}</p>
      <form onSubmit={open} className="mt-8 grid max-w-md gap-4">
        <div>
          <label htmlFor="track-number" className="block text-sm font-medium">
            {t("Order number")}
          </label>
          <input id="track-number" required placeholder="ORD-000123" autoCapitalize="characters" value={number} onChange={(e) => setNumber(e.target.value)} className={`${inputClass} font-mono`} />
        </div>
        <div>
          <label htmlFor="track-phone" className="block text-sm font-medium">
            {t("Phone used at checkout")}
          </label>
          <input id="track-phone" required type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} />
        </div>
        <button type="submit" className={`${buttonClass("primary", "lg")} justify-self-start`}>
          {t("Track order")}
        </button>
      </form>
    </main>
  );
}
