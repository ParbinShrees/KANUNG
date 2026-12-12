import { useSyncExternalStore } from "react";

export interface CartLine {
  variantId: string;
  slug: string;
  name: string;
  size: string;
  color: string;
  sku: string;
  price: number; // paisa, as shown when added; the server prices the order again
  image: string | null;
  quantity: number;
  max: number; // free stock when added; the server checks again at checkout
}

const KEY = "kanung-cart";
const listeners = new Set<() => void>();
let cache: { raw: string | null; lines: CartLine[] } = { raw: null, lines: [] };

function read(): CartLine[] {
  const raw = localStorage.getItem(KEY);
  if (raw !== cache.raw) {
    try {
      cache = { raw, lines: raw ? (JSON.parse(raw) as CartLine[]) : [] };
    } catch {
      cache = { raw, lines: [] };
    }
  }
  return cache.lines;
}

function write(lines: CartLine[]) {
  localStorage.setItem(KEY, JSON.stringify(lines));
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  window.addEventListener("storage", notify); // other tabs
  return () => {
    listeners.delete(notify);
    window.removeEventListener("storage", notify);
  };
}

export const useCart = () => useSyncExternalStore(subscribe, read);

export function addToCart(line: Omit<CartLine, "quantity">, quantity = 1) {
  const lines = read();
  const existing = lines.find((l) => l.variantId === line.variantId);
  const next = Math.min((existing?.quantity ?? 0) + quantity, line.max);
  write(existing ? lines.map((l) => (l.variantId === line.variantId ? { ...line, quantity: next } : l)) : [...lines, { ...line, quantity: next }]);
}

export function setCartQuantity(variantId: string, quantity: number) {
  const lines = read();
  write(quantity <= 0 ? lines.filter((l) => l.variantId !== variantId) : lines.map((l) => (l.variantId === variantId ? { ...l, quantity: Math.min(quantity, l.max) } : l)));
}

export const clearCart = () => write([]);
export const cartTotal = (lines: CartLine[]) => lines.reduce((sum, l) => sum + l.price * l.quantity, 0);
export const cartCount = (lines: CartLine[]) => lines.reduce((sum, l) => sum + l.quantity, 0);
