'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const [items, setItems] = useState([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('vitalcare_cart') || '[]');
      setItems(Array.isArray(saved) ? saved : []);
    } catch {
      setItems([]);
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) {
      localStorage.setItem('vitalcare_cart', JSON.stringify(items));
    }
  }, [items, hydrated]);

  const addToCart = (medicine, qty = 1) => {
    setItems((prev) => {
      if (prev.length > 0 && prev[0].pharmacy_id !== medicine.pharmacy_id) {
        const replace = window.confirm(
          `Your cart has items from "${prev[0].pharmacy_name}". Clear cart and add "${medicine.name}" from "${medicine.pharmacy_name}"?`
        );
        if (!replace) return prev;
        return [{ ...medicine, quantity: qty }];
      }

      const existing = prev.find((i) => i.id === medicine.id);
      if (existing) {
        return prev.map((i) =>
          i.id === medicine.id ? { ...i, quantity: Math.min(medicine.stock || 99, i.quantity + qty) } : i
        );
      }
      return [...prev, { ...medicine, quantity: qty }];
    });
  };

  const updateQuantity = (id, quantity) => {
    if (quantity <= 0) {
      removeFromCart(id);
      return;
    }
    setItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, quantity: Math.min(i.stock || 99, quantity) } : i))
    );
  };

  const removeFromCart = (id) => setItems((prev) => prev.filter((i) => i.id !== id));
  const clearCart = () => setItems([]);

  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const discountTotal = items.reduce((sum, i) => sum + i.price * i.quantity * ((i.discount_percent || 0) / 100), 0);
  const discountedSubtotal = subtotal - discountTotal;
  const deliveryFee = items.length === 0 ? 0 : discountedSubtotal >= 40 ? 0 : 3.5;
  const totalAmount = Number((discountedSubtotal + deliveryFee).toFixed(2));
  const requiresPrescription = items.some((i) => i.requires_prescription === 1 || i.requires_prescription === true);
  const hasRestricted = items.some((i) => i.is_restricted === 1 || i.is_restricted === true);

  return (
    <CartContext.Provider
      value={{
        items,
        addToCart,
        updateQuantity,
        removeFromCart,
        clearCart,
        itemCount,
        subtotal: Number(subtotal.toFixed(2)),
        discountTotal: Number(discountTotal.toFixed(2)),
        deliveryFee,
        totalAmount,
        requiresPrescription,
        hasRestricted
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  return useContext(CartContext);
}
