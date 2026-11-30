import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { CartItem, PublicStoreSettings, User } from '../types';

interface Toast {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface StoreContextValue {
  settings: PublicStoreSettings | null;
  refreshSettings: () => Promise<void>;
  user: User | null;
  token: string | null;
  authLoading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (data: { name: string; email: string; phone: string; password: string }) => Promise<User>;
  setAuthSession: (token: string, user: User) => void;
  logout: () => void;
  cart: CartItem[];
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  addToCart: (item: CartItem, openDrawer?: boolean) => void;
  updateCartQty: (sku: string, qty: number) => void;
  removeFromCart: (sku: string) => void;
  clearCart: () => void;
  cartSubtotal: number;
  cartCount: number;
  wishlistIds: number[];
  toggleWishlist: (productId: number) => Promise<void>;
  notify: (message: string, type?: Toast['type']) => void;
}

const StoreContext = createContext<StoreContextValue | undefined>(undefined);

const CART_STORAGE_KEY = 'kora_atelier_cart_v1';
const TOKEN_STORAGE_KEY = 'kora_atelier_token_v1';

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<PublicStoreSettings | null>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(Boolean(localStorage.getItem(TOKEN_STORAGE_KEY)));
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [wishlistIds, setWishlistIds] = useState<number[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const notify = useCallback((message: string, type: Toast['type'] = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const refreshSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/settings/public');
      if (res.ok) {
        const data = (await res.json()) as PublicStoreSettings;
        setSettings(data);
        if (data.brand_name) {
          document.title = `${data.brand_name} — ${data.brand_tagline || 'Heavyweight Cotton T-Shirts'}`;
        }
      }
    } catch {
      // ignore initial transient fetch error
    }
  }, []);

  useEffect(() => {
    refreshSettings();
  }, [refreshSettings]);

  useEffect(() => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    if (!token) {
      setUser(null);
      setWishlistIds([]);
      setAuthLoading(false);
      return;
    }
    let active = true;
    setAuthLoading(true);
    fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('Invalid session');
        const data = (await res.json()) as { user: User };
        if (active) setUser(data.user);
        return fetch('/api/wishlist', {
          headers: { Authorization: `Bearer ${token}` },
        });
      })
      .then(async (wRes) => {
        if (wRes && wRes.ok && active) {
          const wData = (await wRes.json()) as { products: Array<{ id: number }> };
          setWishlistIds(wData.products.map((p) => p.id));
        }
      })
      .catch(() => {
        if (active) {
          localStorage.removeItem(TOKEN_STORAGE_KEY);
          setToken(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const login = async (email: string, password: string): Promise<User> => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = (await res.json()) as { token?: string; user?: User; error?: string };
    if (!res.ok || !data.token || !data.user) {
      throw new Error(data.error || 'Login failed');
    }
    localStorage.setItem(TOKEN_STORAGE_KEY, data.token);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const register = async (payload: {
    name: string;
    email: string;
    phone: string;
    password: string;
  }): Promise<User> => {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { token?: string; user?: User; error?: string };
    if (!res.ok || !data.token || !data.user) {
      throw new Error(data.error || 'Registration failed');
    }
    localStorage.setItem(TOKEN_STORAGE_KEY, data.token);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const setAuthSession = useCallback((nextToken: string, nextUser: User) => {
    localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const logout = () => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
    setWishlistIds([]);
    notify('Signed out successfully.', 'info');
  };

  const addToCart = (item: CartItem, openDrawer = true) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.sku === item.sku);
      if (idx !== -1) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + item.quantity };
        return next;
      }
      return [...prev, item];
    });
    if (openDrawer) setCartOpen(true);
    notify(`${item.name} (${item.size}) added to bag.`, 'success');
  };

  const updateCartQty = (sku: string, qty: number) => {
    if (qty <= 0) {
      removeFromCart(sku);
      return;
    }
    setCart((prev) => prev.map((c) => (c.sku === sku ? { ...c, quantity: qty } : c)));
  };

  const removeFromCart = (sku: string) => {
    setCart((prev) => prev.filter((c) => c.sku !== sku));
  };

  const clearCart = () => setCart([]);

  const toggleWishlist = async (productId: number) => {
    if (!token) {
      notify('Sign in to save items to your wishlist.', 'info');
      return;
    }
    const isSaved = wishlistIds.includes(productId);
    const res = await fetch(`/api/wishlist/${productId}`, {
      method: isSaved ? 'DELETE' : 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setWishlistIds((prev) =>
        isSaved ? prev.filter((id) => id !== productId) : [...prev, productId]
      );
      notify(isSaved ? 'Removed from wishlist.' : 'Saved to wishlist.', 'success');
    }
  };

  const cartSubtotal = cart.reduce(
    (sum, item) => sum + (item.discount_price ?? item.price) * item.quantity,
    0
  );
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <StoreContext.Provider
      value={{
        settings,
        refreshSettings,
        user,
        token,
        authLoading,
        login,
        register,
        setAuthSession,
        logout,
        cart,
        cartOpen,
        setCartOpen,
        addToCart,
        updateCartQty,
        removeFromCart,
        clearCart,
        cartSubtotal,
        cartCount,
        wishlistIds,
        toggleWishlist,
        notify,
      }}
    >
      {children}
      {/* Toast Notifications */}
      <div
        aria-live="polite"
        className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto px-4 py-3 text-sm font-medium border shadow-lg transition-all ${
              t.type === 'error'
                ? 'bg-surface text-red-300 border-red-800/60'
                : t.type === 'success'
                ? 'bg-surface text-ink border-primary/40'
                : 'bg-surface text-ink border-primary/40'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used within StoreProvider');
  return ctx;
}
