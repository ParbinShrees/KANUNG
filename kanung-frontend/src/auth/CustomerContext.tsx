import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { apiFetch } from "../lib/api.ts";

// The shop customer's session, separate from the staff one (AuthContext).

export interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string | null;
  city: string | null;
}

interface CustomerValue {
  /** undefined while checking, null for a guest. */
  customer: Customer | null | undefined;
  setCustomer: (customer: Customer | null) => void;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (input: { name: string; email: string; phone: string; password: string }) => Promise<void>;
  signOut: () => Promise<void>;
}

const CustomerContext = createContext<CustomerValue | null>(null);

export function CustomerProvider({ children }: { children: ReactNode }) {
  const [customer, setCustomer] = useState<Customer | null | undefined>(undefined);

  useEffect(() => {
    apiFetch<Customer>("/api/account/me")
      .then(setCustomer)
      .catch(() => setCustomer(null));
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    setCustomer(await apiFetch<Customer>("/api/account/login", { method: "POST", body: JSON.stringify({ email, password }) }));
  }, []);
  const signUp = useCallback(async (input: { name: string; email: string; phone: string; password: string }) => {
    setCustomer(await apiFetch<Customer>("/api/account/signup", { method: "POST", body: JSON.stringify(input) }));
  }, []);
  const signOut = useCallback(async () => {
    await apiFetch("/api/account/logout", { method: "POST" }).catch(() => {});
    setCustomer(null);
  }, []);

  return <CustomerContext.Provider value={{ customer, setCustomer, signIn, signUp, signOut }}>{children}</CustomerContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components -- the hook belongs with its provider
export function useCustomer(): CustomerValue {
  const value = useContext(CustomerContext);
  if (!value) throw new Error("useCustomer must be used inside CustomerProvider");
  return value;
}
