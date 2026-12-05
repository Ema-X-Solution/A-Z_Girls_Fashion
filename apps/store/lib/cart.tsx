"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

export type CartItem = {
  variantId: string;
  slug: string;
  title: string;
  size: string;
  color: string;
  price: number;
  image: string | null;
  quantity: number;
};

type Cart = {
  items: CartItem[];
  count: number;
  subtotal: number;
  add: (item: CartItem) => void;
  remove: (variantId: string) => void;
  setQuantity: (variantId: string, quantity: number) => void;
  clear: () => void;
  ready: boolean;
};

const key = "az-store-cart";
const CartContext = createContext<Cart | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(key);
      if (stored) setItems(JSON.parse(stored) as CartItem[]);
    } catch {
      /* ignore a corrupted cart */
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) localStorage.setItem(key, JSON.stringify(items));
  }, [items, ready]);

  const add = useCallback((item: CartItem) => {
    setItems((current) => {
      const existing = current.find((row) => row.variantId === item.variantId);
      if (!existing) return [...current, item];
      return current.map((row) =>
        row.variantId === item.variantId ? { ...row, quantity: Math.min(row.quantity + item.quantity, 10) } : row,
      );
    });
  }, []);
  const remove = useCallback((variantId: string) => setItems((rows) => rows.filter((row) => row.variantId !== variantId)), []);
  const setQuantity = useCallback(
    (variantId: string, quantity: number) =>
      setItems((rows) =>
        rows.map((row) => (row.variantId === variantId ? { ...row, quantity: Math.max(1, Math.min(quantity, 10)) } : row)),
      ),
    [],
  );
  const clear = useCallback(() => setItems([]), []);

  const value = useMemo<Cart>(
    () => ({
      items,
      count: items.reduce((sum, item) => sum + item.quantity, 0),
      subtotal: items.reduce((sum, item) => sum + item.price * item.quantity, 0),
      add,
      remove,
      setQuantity,
      clear,
      ready,
    }),
    [items, add, remove, setQuantity, clear, ready],
  );
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const cart = useContext(CartContext);
  if (!cart) throw new Error("useCart outside CartProvider");
  return cart;
}
