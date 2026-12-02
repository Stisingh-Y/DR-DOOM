import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Check,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  LogOut,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  ShoppingCart,
  Tag,
  Trash2,
  Truck,
  Users,
} from 'lucide-react';
import type {
  AdminStoreSettings,
  Coupon,
  CourierOption,
  Order,
  Product,
  ReturnRequest,
} from '../types';
import { useStore } from '../context/StoreContext';
import { AdminProductModal } from '../components/AdminProductModal';

interface AdminPageProps {
  navigate: (path: string) => void;
}

type AdminSection =
  | 'overview'
  | 'products'
  | 'orders'
  | 'returns'
  | 'coupons'
  | 'customers'
  | 'shiprocket'
  | 'payments';

export function AdminPage({ navigate }: AdminPageProps) {
  const { user, token, settings, login, logout, setAuthSession, notify, refreshSettings } =
    useStore();
  const [section, setSection] = useState<AdminSection>('overview');

  // Admin Setup Wizard & Login Gate State
  const [setupStatusLoading, setSetupStatusLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [authMode, setAuthMode] = useState<'setup' | 'login'>('login');
  const [authError, setAuthError] = useState('');

  const [setupName, setSetupName] = useState('Store Owner');
  const [setupEmail, setSetupEmail] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');
  const [setupBrandName, setSetupBrandName] = useState(settings?.brand_name || 'DOOMSDAY');
  const [settingUp, setSettingUp] = useState(false);
  const [showSetupPass, setShowSetupPass] = useState(false);
  const [showSetupConfirmPass, setShowSetupConfirmPass] = useState(false);

  // Admin Login Form
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);

  // Dashboard Data
  const [metrics, setMetrics] = useState({
    total_orders: 0,
    total_sales_units: 0,
    total_revenue: 0,
    pending_orders: 0,
    shipped_orders: 0,
    delivered_orders: 0,
    cancelled_orders: 0,
  });
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [returns, setReturns] = useState<ReturnRequest[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [customers, setCustomers] = useState<
    Array<{
      email: string;
      name: string;
      phone: string;
      city: string;
      state: string;
      orders_count: number;
      total_spent: number;
      last_order_at: string;
    }>
  >([]);
  const [emailLogs, setEmailLogs] = useState<
    Array<{ id: number; to_email: string; subject: string; status: string; created_at: string }>
  >([]);
  const [adminSettings, setAdminSettings] = useState<AdminStoreSettings | null>(null);

  // Modals & Filters
  const [editingProduct, setEditingProduct] = useState<Product | null | undefined>(undefined);
  const [orderFilter, setOrderFilter] = useState('all');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [orderCouriers, setOrderCouriers] = useState<CourierOption[]>([]);
  const [selectedCourierId, setSelectedCourierId] = useState<number | undefined>();
  const [srBusy, setSrBusy] = useState(false);

  // Coupon Form
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponType, setNewCouponType] = useState<'percent' | 'flat'>('percent');
  const [newCouponValue, setNewCouponValue] = useState('10');
  const [newCouponMin, setNewCouponMin] = useState('999');

  // Settings password fields (write-only)
  const [srPasswordInput, setSrPasswordInput] = useState('');
  const [rzpSecretInput, setRzpSecretInput] = useState('');
  const [smtpPassInput, setSmtpPassInput] = useState('');
  const [pickupTestResult, setPickupTestResult] = useState<string>('');
  const [savingSettings, setSavingSettings] = useState(false);

  // Admin Credentials Change Form
  const [currAdminPass, setCurrAdminPass] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState(user?.email || '');
  const [newAdminPass, setNewAdminPass] = useState('');
  const [showCurrAdminPass, setShowCurrAdminPass] = useState(false);
  const [showNewAdminPass, setShowNewAdminPass] = useState(false);
  const [updatingCreds, setUpdatingCreds] = useState(false);

  useEffect(() => {
    if (user?.email) {
      setNewAdminEmail(user.email);
    }
  }, [user?.email]);

  useEffect(() => {
    if (settings?.brand_name) {
      setSetupBrandName((prev) => (prev === 'DOOMSDAY' ? settings.brand_name : prev));
    }
  }, [settings?.brand_name]);

  useEffect(() => {
    if (user?.role === 'admin') {
      setSetupStatusLoading(false);
      return;
    }
    let active = true;
    setSetupStatusLoading(true);
    fetch('/api/auth/admin-setup-status')
      .then(async (res) => {
        if (!res.ok) return { needsSetup: false };
        return (await res.json()) as { needsSetup: boolean };
      })
      .then((data) => {
        if (!active) return;
        setNeedsSetup(Boolean(data.needsSetup));
        setAuthMode(data.needsSetup ? 'setup' : 'login');
      })
      .catch(() => {
        if (active) setAuthMode('login');
      })
      .finally(() => {
        if (active) setSetupStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.role]);

  const loadAllAdminData = useCallback(async () => {
    if (!token || user?.role !== 'admin') return;
    const headers = { Authorization: `Bearer ${token}` };
    try {
      const [anaRes, prodRes, ordRes, retRes, coupRes, custRes, setRes, logRes] =
        await Promise.all([
          fetch('/api/admin/analytics', { headers }),
          fetch('/api/admin/products', { headers }),
          fetch('/api/admin/orders', { headers }),
          fetch('/api/admin/returns', { headers }),
          fetch('/api/admin/coupons', { headers }),
          fetch('/api/admin/customers', { headers }),
          fetch('/api/admin/settings', { headers }),
          fetch('/api/admin/email-logs', { headers }),
        ]);

      if (anaRes.ok) {
        const d = await anaRes.json();
        setMetrics(d.metrics);
      }
      if (prodRes.ok) setProducts((await prodRes.json()).products || []);
      if (ordRes.ok) {
        const ords = (await ordRes.json()).orders || [];
        setOrders(ords);
        if (selectedOrder) {
          const refreshed = ords.find((o: Order) => o.id === selectedOrder.id);
          if (refreshed) setSelectedOrder(refreshed);
        }
      }
      if (retRes.ok) setReturns((await retRes.json()).returns || []);
      if (coupRes.ok) setCoupons((await coupRes.json()).coupons || []);
      if (custRes.ok) setCustomers((await custRes.json()).customers || []);
      if (setRes.ok) setAdminSettings((await setRes.json()).settings || null);
      if (logRes.ok) setEmailLogs((await logRes.json()).logs || []);
    } catch {
      notify('Error loading admin workspace.', 'error');
    }
  }, [token, user?.role, selectedOrder?.id]);

  useEffect(() => {
    if (user?.role === 'admin') {
      loadAllAdminData();
    }
  }, [user?.role, token]);

  const handleAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const trimmedEmail = setupEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setAuthError('Please enter a valid email address.');
      return;
    }
    if (setupPassword.length < 6) {
      setAuthError('Password must be at least 6 characters long.');
      return;
    }
    if (setupPassword !== setupConfirmPassword) {
      setAuthError('Passwords do not match. Please re-enter carefully.');
      return;
    }
    setSettingUp(true);
    try {
      const res = await fetch('/api/auth/admin-setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: setupName.trim() || 'Store Owner',
          email: trimmedEmail,
          password: setupPassword,
          brand_name: setupBrandName.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        token?: string;
        user?: NonNullable<typeof user>;
        error?: string;
      };
      if (!res.ok || !data.token || !data.user) {
        throw new Error(data.error || 'Unable to complete admin setup.');
      }
      setAuthSession(data.token, data.user);
      setNeedsSetup(false);
      await refreshSettings();
      notify(`Admin Studio configured for ${data.user.email}.`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Admin setup failed';
      setAuthError(msg);
      notify(msg, 'error');
    } finally {
      setSettingUp(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setLoggingIn(true);
    try {
      const u = await login(loginEmail.trim(), loginPass);
      if (u.role !== 'admin') {
        const msg =
          'This email belongs to a Customer account and does not have Admin permissions.';
        setAuthError(msg);
        notify(msg, 'error');
      } else {
        notify('Signed in to Admin Studio.', 'success');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid email or password.';
      setAuthError(msg);
      notify(msg, 'error');
    } finally {
      setLoggingIn(false);
    }
  };

  // Gate non-admins
  if (!user || user.role !== 'admin') {
    const passMinOk = setupPassword.length >= 6;
    const passMatchOk = setupPassword.length > 0 && setupPassword === setupConfirmPassword;

    return (
      <div className="max-w-lg mx-auto px-4 py-12 sm:py-16">
        {setupStatusLoading ? (
          <div className="bg-surface border border-primary/40 p-8 space-y-5 animate-pulse">
            <div className="h-3 w-28 bg-surface" />
            <div className="h-7 w-56 bg-surface" />
            <div className="h-4 w-full bg-surface" />
            <div className="h-11 w-full bg-surface" />
            <div className="h-11 w-full bg-surface" />
            <div className="h-11 w-full bg-surface" />
          </div>
        ) : authMode === 'setup' && needsSetup ? (
          <div className="bg-surface border border-primary/40 p-6 sm:p-8 space-y-6">
            <div>
              <p className="text-xs text-muted">
                First-Time Store Setup · Owner Credentials
              </p>
              <h1 className="font-display text-2xl font-semibold text-ink mt-1 text-balance">
                Set Up Your Admin Studio
              </h1>
              <p className="text-sm text-muted mt-1.5">
                Claim your store with your own email and password to manage T-shirt products,
                Razorpay checkout, and Shiprocket dispatches.
              </p>
            </div>

            {authError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 bg-red-500/10 border border-red-500/40 text-xs text-red-300"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                <span>{authError}</span>
              </div>
            )}

            <form onSubmit={handleAdminSetup} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1.5">
                    Your Name
                  </label>
                  <input
                    type="text"
                    required
                    value={setupName}
                    onChange={(e) => {
                      setSetupName(e.target.value);
                      setAuthError('');
                    }}
                    placeholder="Store Owner"
                    className="w-full h-11 px-3.5 border border-primary/40 text-sm text-ink focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1.5">
                    Brand Name
                  </label>
                  <input
                    type="text"
                    required
                    value={setupBrandName}
                    onChange={(e) => {
                      setSetupBrandName(e.target.value);
                      setAuthError('');
                    }}
                    placeholder="DOOMSDAY"
                    className="w-full h-11 px-3.5 border border-primary/40 text-sm text-ink focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-muted mb-1.5">
                  Admin Email Address
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={setupEmail}
                  onChange={(e) => {
                    setSetupEmail(e.target.value);
                    setAuthError('');
                  }}
                  placeholder="you@example.com"
                  className="w-full h-11 px-3.5 border border-primary/40 text-sm text-ink focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-muted mb-1.5">
                  Create Admin Password
                </label>
                <div className="relative">
                  <input
                    type={showSetupPass ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={setupPassword}
                    onChange={(e) => {
                      setSetupPassword(e.target.value);
                      setAuthError('');
                    }}
                    placeholder="Minimum 6 characters"
                    className="w-full h-11 pl-3.5 pr-11 border border-primary/40 text-sm text-ink focus:outline-none focus:border-accent"
                  />
                  <button
                    type="button"
                    aria-label={showSetupPass ? 'Hide password' : 'Show password'}
                    onClick={() => setShowSetupPass((v) => !v)}
                    className="absolute right-0 top-0 h-11 w-11 flex items-center justify-center text-muted hover:text-accent"
                  >
                    {showSetupPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-muted mb-1.5">
                  Confirm Password
                </label>
                <div className="relative">
                  <input
                    type={showSetupConfirmPass ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={setupConfirmPassword}
                    onChange={(e) => {
                      setSetupConfirmPassword(e.target.value);
                      setAuthError('');
                    }}
                    placeholder="Re-enter your password"
                    className="w-full h-11 pl-3.5 pr-11 border border-primary/40 text-sm text-ink focus:outline-none focus:border-accent"
                  />
                  <button
                    type="button"
                    aria-label={showSetupConfirmPass ? 'Hide confirm password' : 'Show confirm password'}
                    onClick={() => setShowSetupConfirmPass((v) => !v)}
                    className="absolute right-0 top-0 h-11 w-11 flex items-center justify-center text-muted hover:text-accent"
                  >
                    {showSetupConfirmPass ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-muted pt-0.5">
                <span className={`inline-flex items-center gap-1.5 ${passMinOk ? 'text-accent' : ''}`}>
                  <Check className={`w-3.5 h-3.5 ${passMinOk ? 'text-accent' : 'text-muted/70'}`} />
                  At least 6 characters
                </span>
                <span className={`inline-flex items-center gap-1.5 ${passMatchOk ? 'text-accent' : ''}`}>
                  <Check className={`w-3.5 h-3.5 ${passMatchOk ? 'text-accent' : 'text-muted/70'}`} />
                  Passwords match
                </span>
              </div>

              <button
                type="submit"
                disabled={settingUp}
                className="w-full h-11 px-4 bg-accent text-bg text-sm font-semibold hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {settingUp ? 'Creating Admin Studio...' : 'Create Admin Account & Enter Studio'}
              </button>
            </form>

            <div className="pt-4 border-t border-primary/40 flex flex-wrap items-center justify-between gap-3 text-xs">
              <button
                type="button"
                onClick={() => {
                  setAuthError('');
                  setAuthMode('login');
                }}
                className="text-muted hover:text-accent underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                Already configured? Sign in
              </button>
              <button
                type="button"
                disabled={settingUp || loggingIn}
                onClick={async () => {
                  setAuthError('');
                  setLoggingIn(true);
                  try {
                    const u = await login('admin@koraatelier.in', 'Admin@123456');
                    if (u.role === 'admin') {
                      notify('Signed in with starter Admin account.', 'success');
                    }
                  } catch (err) {
                    const msg = err instanceof Error ? err.message : 'Login failed';
                    setAuthError(msg);
                    notify(msg, 'error');
                  } finally {
                    setLoggingIn(false);
                  }
                }}
                className="text-muted hover:text-accent whitespace-nowrap shrink-0"
              >
                Use starter demo credentials
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-surface border border-primary/40 p-6 sm:p-8 space-y-6">
            <div>
              <p className="text-xs text-muted">Store Control · Administrator Access</p>
              <h1 className="font-display text-2xl font-semibold text-ink mt-1 text-balance">
                Admin Studio Sign In
              </h1>
              <p className="text-sm text-muted mt-1.5">
                Sign in with your administrator email and password to manage products, Razorpay,
                and Shiprocket.
              </p>
            </div>

            {user && user.role !== 'admin' && (
              <div className="p-3.5 bg-amber-500/10 border border-amber-500/40 text-xs text-amber-300 space-y-2">
                <p>
                  You are currently signed in as customer <span className="font-medium">{user.email}</span>,
                  which does not have Admin Studio privileges.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setAuthError('');
                  }}
                  className="px-3 py-1.5 bg-surface border border-amber-500/50 text-amber-200 font-medium hover:bg-amber-500/15 whitespace-nowrap shrink-0"
                >
                  Sign out customer session
                </button>
              </div>
            )}

            {authError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 bg-red-500/10 border border-red-500/40 text-xs text-red-300"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                <span>{authError}</span>
              </div>
            )}

            <form onSubmit={handleAdminLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-muted mb-1.5">Admin Email</label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={loginEmail}
                  onChange={(e) => {
                    setLoginEmail(e.target.value);
                    setAuthError('');
                  }}
                  placeholder="you@example.com"
                  className="w-full h-11 px-3.5 border border-primary/40 text-sm text-ink focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1.5">Password</label>
                <div className="relative">
                  <input
                    type={showLoginPass ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={loginPass}
                    onChange={(e) => {
                      setLoginPass(e.target.value);
                      setAuthError('');
                    }}
                    className="w-full h-11 pl-3.5 pr-11 border border-primary/40 text-sm text-ink focus:outline-none focus:border-accent"
                  />
                  <button
                    type="button"
                    aria-label={showLoginPass ? 'Hide password' : 'Show password'}
                    onClick={() => setShowLoginPass((v) => !v)}
                    className="absolute right-0 top-0 h-11 w-11 flex items-center justify-center text-muted hover:text-accent"
                  >
                    {showLoginPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={loggingIn}
                className="w-full h-11 px-4 bg-accent text-bg text-sm font-semibold hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {loggingIn ? 'Authenticating...' : 'Enter Admin Studio'}
              </button>
            </form>

            {needsSetup && (
              <div className="pt-4 border-t border-primary/40 flex items-center justify-between gap-3 text-xs">
                <span className="text-muted">Haven&apos;t set up your email yet?</span>
                <button
                  type="button"
                  onClick={() => {
                    setAuthError('');
                    setAuthMode('setup');
                  }}
                  className="font-medium text-ink underline underline-offset-4 whitespace-nowrap shrink-0"
                >
                  Open First-Time Setup Wizard
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  const handleToggleProductEnabled = async (prod: Product) => {
    const res = await fetch(`/api/admin/products/${prod.id}`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ is_enabled: !prod.is_enabled }),
    });
    if (res.ok) {
      notify(`${prod.name} ${!prod.is_enabled ? 'enabled' : 'disabled'}.`, 'info');
      loadAllAdminData();
    }
  };

  const handleDeleteProduct = async (prod: Product) => {
    const res = await fetch(`/api/admin/products/${prod.id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    if (res.ok) {
      notify(`${prod.name} deleted.`, 'info');
      loadAllAdminData();
    }
  };

  const handleShiprocketAction = async (
    orderId: number,
    action: 'create' | 'couriers' | 'awb' | 'pickup' | 'label' | 'invoice' | 'track' | 'cancel',
    body?: Record<string, unknown>
  ) => {
    setSrBusy(true);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/shiprocket/${action}`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify(body || {}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Shiprocket ${action} failed`);

      if (action === 'couriers') {
        setOrderCouriers(data.couriers || []);
        if (data.recommended_courier) {
          setSelectedCourierId(data.recommended_courier.courier_company_id);
        }
        notify(`Loaded ${data.couriers?.length || 0} live Shiprocket couriers.`, 'success');
      } else {
        if (data.order) setSelectedOrder(data.order);
        notify(`Shiprocket ${action} completed.`, 'success');
        loadAllAdminData();
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Shiprocket operation failed', 'error');
    } finally {
      setSrBusy(false);
    }
  };

  const handleOrderStatusChange = async (orderId: number, order_status: Order['order_status']) => {
    const res = await fetch(`/api/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ order_status }),
    });
    if (res.ok) {
      const data = await res.json();
      setSelectedOrder(data.order);
      loadAllAdminData();
      notify(`Order updated to ${order_status}.`, 'success');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminSettings) return;
    setSavingSettings(true);
    try {
      const payload: Record<string, unknown> = { ...adminSettings };
      if (srPasswordInput.trim()) payload.shiprocket_password = srPasswordInput.trim();
      if (rzpSecretInput.trim()) payload.razorpay_key_secret = rzpSecretInput.trim();
      if (smtpPassInput.trim()) payload.smtp_pass = smtpPassInput.trim();

      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save settings');
      setAdminSettings(data.settings);
      setSrPasswordInput('');
      setRzpSecretInput('');
      setSmtpPassInput('');
      await refreshSettings();
      notify('Settings saved securely.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleTestShiprocket = async () => {
    setPickupTestResult('Testing Shiprocket credentials...');
    try {
      const res = await fetch('/api/admin/shiprocket/test', {
        method: 'POST',
        headers: authHeaders,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Connection failed');
      const locs = (data.pickup_locations || [])
        .map((l: { pickup_location?: string; pin_code?: string }) => `${l.pickup_location} (${l.pin_code})`)
        .join(', ');
      setPickupTestResult(`Connected! Active pickup locations: ${locs || 'Primary'}`);
      notify('Shiprocket API connection verified.', 'success');
    } catch (err) {
      setPickupTestResult(err instanceof Error ? err.message : 'Failed');
      notify(err instanceof Error ? err.message : 'Connection failed', 'error');
    }
  };

  const filteredOrders = orders.filter((o) =>
    orderFilter === 'all' ? true : o.order_status === orderFilter
  );

  const navLinks: Array<{ id: AdminSection; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'products', label: 'Products & Stock', icon: <Package className="w-4 h-4" /> },
    { id: 'orders', label: 'Orders & Dispatch', icon: <ShoppingCart className="w-4 h-4" /> },
    { id: 'returns', label: 'Returns & Refunds', icon: <RotateCcw className="w-4 h-4" /> },
    { id: 'coupons', label: 'Coupons', icon: <Tag className="w-4 h-4" /> },
    { id: 'customers', label: 'Customers', icon: <Users className="w-4 h-4" /> },
    { id: 'shiprocket', label: 'Shiprocket API', icon: <Truck className="w-4 h-4" /> },
    { id: 'payments', label: 'Payments & Store', icon: <CreditCard className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-[82vh] bg-bg flex flex-col lg:flex-row border-b border-primary/40">
      {/* Sidebar */}
      <aside className="w-full lg:w-64 bg-surface border-b lg:border-b-0 lg:border-r border-primary/40 p-4 flex flex-col justify-between shrink-0">
        <div className="space-y-6">
          <div className="px-2 pt-2">
            <p className="text-[11px] uppercase tracking-widest text-muted">Admin Studio</p>
            <p className="font-display text-base font-semibold text-ink">
              {adminSettings?.brand_name || 'DOOMSDAY'}
            </p>
          </div>
          <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-2 lg:pb-0">
            {navLinks.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`flex items-center gap-2.5 px-3 py-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors text-left ${
                  section === item.id
                    ? 'bg-accent text-bg'
                    : 'text-muted hover:bg-surface hover:text-accent'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="hidden lg:block pt-6 border-t border-primary/40 space-y-2">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs text-muted hover:text-accent"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>View Live Storefront</span>
          </button>
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs text-muted hover:text-red-400"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <main className="flex-1 p-5 sm:p-8 lg:p-10 max-w-6xl w-full space-y-8">
        {/* SECTION: OVERVIEW */}
        {section === 'overview' && (
          <div className="space-y-8">
            <div className="flex items-center justify-between">
              <h1 className="font-display text-2xl font-semibold text-ink">
                Business Overview
              </h1>
              <button
                type="button"
                onClick={loadAllAdminData}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-primary/40 bg-surface text-xs font-medium hover:border-accent"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {[
                { label: 'Total Orders', value: metrics.total_orders },
                { label: 'Units Sold', value: metrics.total_sales_units },
                {
                  label: 'Total Revenue',
                  value: `₹${metrics.total_revenue.toLocaleString('en-IN')}`,
                },
                { label: 'Pending', value: metrics.pending_orders },
                { label: 'Shipped', value: metrics.shipped_orders },
                { label: 'Delivered', value: metrics.delivered_orders },
                { label: 'Cancelled', value: metrics.cancelled_orders },
              ].map((stat) => (
                <div key={stat.label} className="bg-surface border border-primary/40 p-4 space-y-1">
                  <p className="text-[11px] text-muted">{stat.label}</p>
                  <p className="font-mono-tabular text-lg font-semibold text-ink">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-7 bg-surface border border-primary/40 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-ink">
                    Recent Orders
                  </h2>
                  <button
                    type="button"
                    onClick={() => setSection('orders')}
                    className="text-xs underline text-muted"
                  >
                    Manage All
                  </button>
                </div>
                {orders.length === 0 ? (
                  <p className="text-xs text-muted py-6">No customer orders yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="border-b border-primary/40 text-muted">
                        <tr>
                          <th className="py-2 pr-3">Order</th>
                          <th className="py-2 pr-3">Customer</th>
                          <th className="py-2 pr-3">Status</th>
                          <th className="py-2 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-primary/20">
                        {orders.slice(0, 6).map((o) => (
                          <tr
                            key={o.id}
                            onClick={() => {
                              setSelectedOrder(o);
                              setSection('orders');
                            }}
                            className="cursor-pointer hover:bg-surface"
                          >
                            <td className="py-2.5 pr-3 font-mono-tabular font-medium">
                              {o.order_number}
                            </td>
                            <td className="py-2.5 pr-3">{o.customer_name}</td>
                            <td className="py-2.5 pr-3 capitalize">
                              {o.order_status.replace('_', ' ')}
                            </td>
                            <td className="py-2.5 text-right font-mono-tabular">
                              ₹{o.total_amount.toLocaleString('en-IN')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 bg-surface border border-primary/40 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-ink">
                    Inventory Summary
                  </h2>
                  <button
                    type="button"
                    onClick={() => setSection('products')}
                    className="text-xs underline text-muted"
                  >
                    Edit Catalog
                  </button>
                </div>
                <div className="divide-y divide-primary/20 text-xs">
                  {products.slice(0, 6).map((p) => (
                    <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                      <span className="truncate font-medium text-ink">{p.name}</span>
                      <span className="font-mono-tabular text-muted shrink-0">
                        {p.total_stock} units
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SECTION: PRODUCTS & INVENTORY */}
        {section === 'products' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-semibold text-ink">
                  Products & Inventory
                </h1>
                <p className="text-xs text-muted mt-1">
                  Add, edit, upload images, adjust prices, sizes, colours, and stock quantities.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-accent text-bg text-xs font-semibold hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59] self-start"
              >
                <Plus className="w-4 h-4" />
                <span>Add New T-Shirt</span>
              </button>
            </div>

            <div className="bg-surface border border-primary/40 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-surface border-b border-primary/40 text-muted">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Price</th>
                    <th className="px-4 py-3">Stock</th>
                    <th className="px-4 py-3">Flags</th>
                    <th className="px-4 py-3">Visibility</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-primary/20">
                  {products.map((p) => (
                    <tr key={p.id} className="hover:bg-surface">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <img
                            src={p.images[0] || ''}
                            alt={p.name}
                            loading="lazy"
                            decoding="async"
                            className="w-10 h-10 object-cover bg-surface border border-primary/40 shrink-0"
                          />
                          <div>
                            <p className="font-medium text-ink">{p.name}</p>
                            <p className="text-[11px] text-muted">
                              {p.sizes.join(', ')} · {p.colors.length} colours
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-muted">{p.category}</td>
                      <td className="px-4 py-3 font-mono-tabular">
                        {p.discount_price ? (
                          <span>
                            ₹{p.discount_price}{' '}
                            <span className="text-muted line-through">₹{p.price}</span>
                          </span>
                        ) : (
                          `₹${p.price}`
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono-tabular">{p.total_stock}</td>
                      <td className="px-4 py-3 text-muted">
                        {[
                          p.is_new_arrival ? 'New Arrival' : '',
                          p.is_best_seller ? 'Best Seller' : '',
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'Standard'}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => handleToggleProductEnabled(p)}
                          className={`px-2.5 py-1 text-[11px] font-medium border ${
                            p.is_enabled
                              ? 'border-accent/50 bg-accent/10 text-accent'
                              : 'border-primary/40 bg-surface text-muted'
                          }`}
                        >
                          {p.is_enabled ? 'Enabled' : 'Disabled'}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setEditingProduct(p)}
                          className="px-2.5 py-1 border border-primary/40 text-xs font-medium hover:border-accent"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(p)}
                          aria-label={`Delete ${p.name}`}
                          className="p-1 text-muted hover:text-red-400 align-middle"
                        >
                          <Trash2 className="w-4 h-4 inline" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {products.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-12 text-center text-muted">
                        No T-shirts in catalog yet. Click “Add New T-Shirt” to create your first
                        product.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SECTION: ORDERS & SHIPROCKET FULFILLMENT */}
        {section === 'orders' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h1 className="font-display text-2xl font-semibold text-ink">
                Orders & Shiprocket Fulfillment
              </h1>
              <div className="flex flex-wrap gap-1.5">
                {['all', 'confirmed', 'processing', 'shipped', 'in_transit', 'delivered', 'cancelled'].map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setOrderFilter(st)}
                      className={`px-3 py-1.5 text-xs font-medium capitalize border ${
                        orderFilter === st
                          ? 'bg-accent text-bg border-accent'
                          : 'bg-surface text-muted border-primary/40'
                      }`}
                    >
                      {st.replace('_', ' ')}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 bg-surface border border-primary/40 overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-surface border-b border-primary/40 text-muted">
                    <tr>
                      <th className="px-3.5 py-3">Order #</th>
                      <th className="px-3.5 py-3">Customer</th>
                      <th className="px-3.5 py-3">Payment</th>
                      <th className="px-3.5 py-3">Status</th>
                      <th className="px-3.5 py-3">Shiprocket AWB</th>
                      <th className="px-3.5 py-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-primary/20">
                    {filteredOrders.map((o) => (
                      <tr
                        key={o.id}
                        onClick={() => {
                          setSelectedOrder(o);
                          setOrderCouriers([]);
                        }}
                        className={`cursor-pointer hover:bg-surface ${
                          selectedOrder?.id === o.id ? 'bg-surface' : ''
                        }`}
                      >
                        <td className="px-3.5 py-3 font-mono-tabular font-medium">
                          {o.order_number}
                        </td>
                        <td className="px-3.5 py-3">
                          <p className="font-medium">{o.customer_name}</p>
                          <p className="text-[11px] text-muted">{o.pincode}</p>
                        </td>
                        <td className="px-3.5 py-3 uppercase">
                          {o.payment_method} · {o.payment_status.replace('_', ' ')}
                        </td>
                        <td className="px-3.5 py-3 capitalize">
                          {o.order_status.replace('_', ' ')}
                        </td>
                        <td className="px-3.5 py-3 font-mono-tabular">
                          {o.shiprocket_awb || (o.shiprocket_order_id ? 'Created' : '—')}
                        </td>
                        <td className="px-3.5 py-3 text-right font-mono-tabular font-semibold">
                          ₹{o.total_amount.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                    {filteredOrders.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-10 text-center text-muted">
                          No orders in this status filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Order & Shiprocket Inspector */}
              <div className="lg:col-span-5 bg-surface border border-primary/40 p-5 space-y-5">
                {!selectedOrder ? (
                  <p className="text-xs text-muted py-8 text-center">
                    Select any order from the table to manage fulfillment, AWB, shipping labels,
                    invoices, and live tracking.
                  </p>
                ) : (
                  <>
                    <div className="border-b border-primary/40 pb-4 flex items-start justify-between">
                      <div>
                        <p className="font-mono-tabular text-base font-semibold text-ink">
                          {selectedOrder.order_number}
                        </p>
                        <p className="text-xs text-muted">
                          {selectedOrder.customer_name} · {selectedOrder.customer_phone}
                        </p>
                        <p className="text-xs text-muted mt-1">
                          {selectedOrder.shipping_address}, {selectedOrder.city},{' '}
                          {selectedOrder.state} - {selectedOrder.pincode}
                        </p>
                      </div>
                      <select
                        value={selectedOrder.order_status}
                        onChange={(e) =>
                          handleOrderStatusChange(
                            selectedOrder.id,
                            e.target.value as Order['order_status']
                          )
                        }
                        className="px-2 py-1 border border-primary/40 text-xs bg-surface"
                      >
                        {[
                          'pending',
                          'confirmed',
                          'processing',
                          'shipped',
                          'in_transit',
                          'delivered',
                          'cancelled',
                        ].map((s) => (
                          <option key={s} value={s}>
                            {s.replace('_', ' ')}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5 text-xs">
                      {selectedOrder.items.map((i) => (
                        <div key={i.sku} className="flex justify-between">
                          <span>
                            {i.name} ({i.size}/{i.color}) × {i.quantity}
                          </span>
                          <span className="font-mono-tabular">
                            ₹{(i.unit_price * i.quantity).toLocaleString('en-IN')}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Shiprocket Actions */}
                    <div className="border-t border-primary/40 pt-4 space-y-3">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                        Shiprocket Fulfillment Console
                      </p>

                      <div className="grid grid-cols-2 gap-2 text-[11px] bg-surface border border-primary/40 p-3 font-mono-tabular">
                        <div>SR Order: {selectedOrder.shiprocket_order_id || 'Not created'}</div>
                        <div>Shipment: {selectedOrder.shiprocket_shipment_id || '—'}</div>
                        <div>AWB: {selectedOrder.shiprocket_awb || 'Not assigned'}</div>
                        <div>Courier: {selectedOrder.shiprocket_courier_name || '—'}</div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        {selectedOrder.payment_status !== 'paid' ? (
                          <div className="col-span-2 p-3 bg-amber-500/10 border border-amber-500/40 text-amber-300 text-xs">
                            Unpaid Order — Shiprocket shipments can only be created after
                            Razorpay payment verification succeeds.
                          </div>
                        ) : (
                          <>
                            {!selectedOrder.shiprocket_order_id && (
                              <button
                                type="button"
                                disabled={srBusy}
                                onClick={() => handleShiprocketAction(selectedOrder.id, 'create')}
                                className="col-span-2 py-2 bg-accent text-bg text-xs font-medium hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59]"
                              >
                                Create Prepaid Shiprocket Order
                              </button>
                            )}

                            {selectedOrder.shiprocket_shipment_id &&
                              !selectedOrder.shiprocket_awb && (
                                <>
                                  <button
                                    type="button"
                                    disabled={srBusy}
                                    onClick={() =>
                                      handleShiprocketAction(selectedOrder.id, 'couriers')
                                    }
                                    className="py-2 border border-primary/40 text-xs font-medium hover:border-accent"
                                  >
                                    Fetch Couriers
                                  </button>
                                  <button
                                    type="button"
                                    disabled={srBusy}
                                    onClick={() =>
                                      handleShiprocketAction(selectedOrder.id, 'awb', {
                                        courier_id: selectedCourierId,
                                      })
                                    }
                                    className="py-2 bg-accent text-bg text-xs font-medium hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59]"
                                  >
                                    Generate AWB
                                  </button>
                                </>
                              )}

                            {orderCouriers.length > 0 && !selectedOrder.shiprocket_awb && (
                              <div className="col-span-2 space-y-1.5 border border-primary/40 p-2.5 max-h-40 overflow-y-auto">
                                {orderCouriers.map((c) => (
                                  <label
                                    key={c.courier_company_id}
                                    className="flex items-center justify-between text-xs cursor-pointer"
                                  >
                                    <span className="flex items-center gap-1.5">
                                      <input
                                        type="radio"
                                        name="adminCourier"
                                        checked={selectedCourierId === c.courier_company_id}
                                        onChange={() =>
                                          setSelectedCourierId(c.courier_company_id)
                                        }
                                      />
                                      <span>{c.courier_name}</span>
                                    </span>
                                    <span className="font-mono-tabular">
                                      ₹{Math.round(c.rate)}
                                    </span>
                                  </label>
                                ))}
                              </div>
                            )}

                            {selectedOrder.shiprocket_awb && (
                              <>
                                <button
                                  type="button"
                                  disabled={srBusy}
                                  onClick={() => handleShiprocketAction(selectedOrder.id, 'pickup')}
                                  className="py-2 border border-primary/40 text-xs font-medium hover:border-accent"
                                >
                                  Schedule Pickup
                                </button>
                                <button
                                  type="button"
                                  disabled={srBusy}
                                  onClick={() => handleShiprocketAction(selectedOrder.id, 'track')}
                                  className="py-2 border border-primary/40 text-xs font-medium hover:border-accent"
                                >
                                  Sync Tracking
                                </button>
                                <button
                                  type="button"
                                  disabled={srBusy}
                                  onClick={() => handleShiprocketAction(selectedOrder.id, 'label')}
                                  className="py-2 border border-primary/40 text-xs font-medium hover:border-accent"
                                >
                                  Generate Label
                                </button>
                                <button
                                  type="button"
                                  disabled={srBusy}
                                  onClick={() =>
                                    handleShiprocketAction(selectedOrder.id, 'invoice')
                                  }
                                  className="py-2 border border-primary/40 text-xs font-medium hover:border-accent"
                                >
                                  Generate Invoice
                                </button>
                              </>
                            )}
                          </>
                        )}

                        {selectedOrder.order_status !== 'cancelled' && (
                          <button
                            type="button"
                            disabled={srBusy}
                            onClick={() => handleShiprocketAction(selectedOrder.id, 'cancel')}
                            className="col-span-2 py-2 border border-red-500/40 text-red-300 text-xs font-medium hover:bg-red-500/15"
                          >
                            Cancel Order &amp; Shipment
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-3 text-xs pt-1">
                        {selectedOrder.shiprocket_label_url && (
                          <a
                            href={selectedOrder.shiprocket_label_url}
                            target="_blank"
                            rel="noreferrer"
                            className="underline text-ink font-medium"
                          >
                            Download Label PDF
                          </a>
                        )}
                        {selectedOrder.shiprocket_invoice_url && (
                          <a
                            href={selectedOrder.shiprocket_invoice_url}
                            target="_blank"
                            rel="noreferrer"
                            className="underline text-ink font-medium"
                          >
                            Download Invoice PDF
                          </a>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* SECTION: RETURNS */}
        {section === 'returns' && (
          <div className="space-y-6">
            <h1 className="font-display text-2xl font-semibold text-ink">
              Return & Refund Requests
            </h1>
            <div className="bg-surface border border-primary/40 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-surface border-b border-primary/40 text-muted">
                  <tr>
                    <th className="px-4 py-3">Order #</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Update Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-primary/20">
                  {returns.map((ret) => (
                    <tr key={ret.id}>
                      <td className="px-4 py-3 font-mono-tabular font-medium">
                        {ret.order_number}
                      </td>
                      <td className="px-4 py-3">{ret.customer_email}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium">{ret.reason}</p>
                        <p className="text-muted">{ret.details}</p>
                      </td>
                      <td className="px-4 py-3 capitalize">{ret.status.replace('_', ' ')}</td>
                      <td className="px-4 py-3">
                        <select
                          value={ret.status}
                          onChange={async (e) => {
                            await fetch(`/api/admin/returns/${ret.id}`, {
                              method: 'PATCH',
                              headers: authHeaders,
                              body: JSON.stringify({ status: e.target.value }),
                            });
                            loadAllAdminData();
                            notify('Return status updated.', 'success');
                          }}
                          className="px-2 py-1 border border-primary/40 bg-surface"
                        >
                          {['requested', 'approved', 'pickup_scheduled', 'refunded', 'rejected'].map(
                            (st) => (
                              <option key={st} value={st}>
                                {st.replace('_', ' ')}
                              </option>
                            )
                          )}
                        </select>
                      </td>
                    </tr>
                  ))}
                  {returns.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-muted">
                        No return requests submitted yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SECTION: COUPONS */}
        {section === 'coupons' && (
          <div className="space-y-6">
            <h1 className="font-display text-2xl font-semibold text-ink">
              Discount Coupons
            </h1>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await fetch('/api/admin/coupons', {
                  method: 'POST',
                  headers: authHeaders,
                  body: JSON.stringify({
                    code: newCouponCode,
                    discount_type: newCouponType,
                    discount_value: Number(newCouponValue),
                    min_order_amount: Number(newCouponMin || 0),
                  }),
                });
                const d = await res.json();
                if (!res.ok) {
                  notify(d.error || 'Failed to add coupon', 'error');
                  return;
                }
                setNewCouponCode('');
                loadAllAdminData();
                notify('Coupon created.', 'success');
              }}
              className="bg-surface border border-primary/40 p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
            >
              <div>
                <label className="block text-xs font-medium text-muted mb-1">Code</label>
                <input
                  type="text"
                  required
                  value={newCouponCode}
                  onChange={(e) => setNewCouponCode(e.target.value.toUpperCase())}
                  placeholder="DROP20"
                  className="w-full px-3 py-2 border border-primary/40 text-xs font-mono-tabular uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">Type</label>
                <select
                  value={newCouponType}
                  onChange={(e) => setNewCouponType(e.target.value as 'percent' | 'flat')}
                  className="w-full px-3 py-2 border border-primary/40 text-xs bg-surface"
                >
                  <option value="percent">Percentage (%)</option>
                  <option value="flat">Flat INR (₹)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">Value</label>
                <input
                  type="number"
                  required
                  value={newCouponValue}
                  onChange={(e) => setNewCouponValue(e.target.value)}
                  className="w-full px-3 py-2 border border-primary/40 text-xs font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  Min Order (₹)
                </label>
                <input
                  type="number"
                  value={newCouponMin}
                  onChange={(e) => setNewCouponMin(e.target.value)}
                  className="w-full px-3 py-2 border border-primary/40 text-xs font-mono-tabular"
                />
              </div>
              <button
                type="submit"
                className="py-2 px-4 bg-accent text-bg text-xs font-semibold hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59]"
              >
                Create Coupon
              </button>
            </form>

            <div className="bg-surface border border-primary/40 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-surface border-b border-primary/40 text-muted">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Discount</th>
                    <th className="px-4 py-3">Min Order</th>
                    <th className="px-4 py-3">Used</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Delete</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-primary/20">
                  {coupons.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-3 font-mono-tabular font-semibold">{c.code}</td>
                      <td className="px-4 py-3 font-mono-tabular">
                        {c.discount_type === 'percent'
                          ? `${c.discount_value}%`
                          : `₹${c.discount_value}`}
                      </td>
                      <td className="px-4 py-3 font-mono-tabular">₹{c.min_order_amount}</td>
                      <td className="px-4 py-3 font-mono-tabular">{c.used_count}</td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(`/api/admin/coupons/${c.id}`, {
                              method: 'PUT',
                              headers: authHeaders,
                              body: JSON.stringify({ is_active: !c.is_active }),
                            });
                            loadAllAdminData();
                          }}
                          className="underline"
                        >
                          {c.is_active ? 'Active' : 'Paused'}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(`/api/admin/coupons/${c.id}`, {
                              method: 'DELETE',
                              headers: authHeaders,
                            });
                            loadAllAdminData();
                          }}
                          className="text-muted hover:text-red-400"
                        >
                          <Trash2 className="w-4 h-4 inline" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SECTION: CUSTOMERS */}
        {section === 'customers' && (
          <div className="space-y-6">
            <h1 className="font-display text-2xl font-semibold text-ink">Customers</h1>
            <div className="bg-surface border border-primary/40 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-surface border-b border-primary/40 text-muted">
                  <tr>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Phone</th>
                    <th className="px-4 py-3">City / State</th>
                    <th className="px-4 py-3">Orders</th>
                    <th className="px-4 py-3 text-right">Total Spend</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-primary/20">
                  {customers.map((c) => (
                    <tr key={c.email}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-ink">{c.name}</p>
                        <p className="text-muted">{c.email}</p>
                      </td>
                      <td className="px-4 py-3 font-mono-tabular">{c.phone}</td>
                      <td className="px-4 py-3">
                        {c.city}, {c.state}
                      </td>
                      <td className="px-4 py-3 font-mono-tabular">{c.orders_count}</td>
                      <td className="px-4 py-3 text-right font-mono-tabular font-semibold">
                        ₹{c.total_spent.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                  {customers.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-muted">
                        Customer profiles populate automatically as orders are placed.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SECTION: SHIPROCKET SETTINGS */}
        {section === 'shiprocket' && adminSettings && (
          <form onSubmit={handleSaveSettings} className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-semibold text-ink">
                  Shiprocket API Configuration
                </h1>
                <p className="text-xs text-muted mt-1">
                  Credentials are encrypted at rest with AES-256-GCM and never exposed to the
                  storefront.
                </p>
              </div>
              <button
                type="button"
                onClick={handleTestShiprocket}
                className="px-4 py-2 border border-accent text-xs font-semibold hover:bg-accent hover:text-bg transition-colors self-start"
              >
                Test Connection & Pickups
              </button>
            </div>

            {pickupTestResult && (
              <div className="p-3.5 bg-surface border border-primary/40 text-xs text-ink">
                {pickupTestResult}
              </div>
            )}

            <div className="bg-surface border border-primary/40 p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  Shiprocket API User Email
                </label>
                <input
                  type="email"
                  value={adminSettings.shiprocket_email}
                  onChange={(e) =>
                    setAdminSettings({ ...adminSettings, shiprocket_email: e.target.value })
                  }
                  placeholder="api-user@yourbrand.in"
                  className="w-full px-3 py-2 border border-primary/40 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  Shiprocket API Password{' '}
                  {adminSettings.shiprocket_has_password ? '(Saved — leave blank to keep)' : ''}
                </label>
                <input
                  type="password"
                  value={srPasswordInput}
                  onChange={(e) => setSrPasswordInput(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 border border-primary/40 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  Pickup Location Nickname (in Shiprocket)
                </label>
                <input
                  type="text"
                  value={adminSettings.shiprocket_pickup_location}
                  onChange={(e) =>
                    setAdminSettings({
                      ...adminSettings,
                      shiprocket_pickup_location: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 border border-primary/40 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  Warehouse Pickup PIN Code
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={adminSettings.pickup_pincode}
                  onChange={(e) =>
                    setAdminSettings({ ...adminSettings, pickup_pincode: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-primary/40 text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  Channel ID (Optional)
                </label>
                <input
                  type="text"
                  value={adminSettings.shiprocket_channel_id}
                  onChange={(e) =>
                    setAdminSettings({ ...adminSettings, shiprocket_channel_id: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-primary/40 text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  Free Shipping Threshold (₹)
                </label>
                <input
                  type="number"
                  value={adminSettings.free_shipping_threshold}
                  onChange={(e) =>
                    setAdminSettings({
                      ...adminSettings,
                      free_shipping_threshold: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 border border-primary/40 text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  Fallback Flat Shipping Rate (₹)
                </label>
                <input
                  type="number"
                  value={adminSettings.flat_shipping_rate}
                  onChange={(e) =>
                    setAdminSettings({
                      ...adminSettings,
                      flat_shipping_rate: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 border border-primary/40 text-sm font-mono-tabular"
                />
              </div>
              <div className="flex items-center pt-5">
                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={adminSettings.auto_shiprocket_on_confirm}
                    onChange={(e) =>
                      setAdminSettings({
                        ...adminSettings,
                        auto_shiprocket_on_confirm: e.target.checked,
                      })
                    }
                    className="accent-accent"
                  />
                  <span>Automatically create Shiprocket shipment on confirmed orders</span>
                </label>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="px-6 py-3 bg-accent text-bg text-xs font-semibold hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59]"
            >
              {savingSettings ? 'Saving...' : 'Save Shiprocket Settings'}
            </button>
          </form>
        )}

        {/* SECTION: PAYMENTS, STOREFRONT & EMAIL */}
        {section === 'payments' && adminSettings && (
          <form onSubmit={handleSaveSettings} className="space-y-8">
            <h1 className="font-display text-2xl font-semibold text-ink">
              Payments, Brand & Email Settings
            </h1>

            {/* Razorpay Prepaid Payment Gateway */}
            <div className="bg-surface border border-primary/40 p-6 space-y-5">
              <h2 className="font-display text-base font-semibold text-ink flex items-center gap-2">
                <CreditCard className="w-4 h-4" />
                <span>Prepaid Indian Payment Gateway (Razorpay)</span>
              </h2>
              <p className="text-xs text-muted">
                Prepaid only mode is active: orders are confirmed and dispatched to Shiprocket only
                after Razorpay payment signature verification.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">
                    Razorpay Key ID
                  </label>
                  <input
                    type="text"
                    value={adminSettings.razorpay_key_id}
                    onChange={(e) =>
                      setAdminSettings({ ...adminSettings, razorpay_key_id: e.target.value })
                    }
                    placeholder="rzp_live_... or rzp_test_..."
                    className="w-full px-3 py-2 border border-primary/40 text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">
                    Razorpay Key Secret{' '}
                    {adminSettings.razorpay_has_secret ? '(Saved — leave blank to keep)' : ''}
                  </label>
                  <input
                    type="password"
                    value={rzpSecretInput}
                    onChange={(e) => setRzpSecretInput(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3 py-2 border border-primary/40 text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-5 pt-2 text-xs font-medium">
                {(
                  [
                    ['razorpay_enabled', 'Enable Razorpay Prepaid Checkout'],
                    ['upi_enabled', 'UPI (GPay / PhonePe / Paytm)'],
                    ['card_enabled', 'Credit / Debit Cards'],
                    ['netbanking_enabled', 'Net Banking'],
                    ['wallet_enabled', 'Wallets'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(adminSettings[key])}
                      onChange={(e) =>
                        setAdminSettings({ ...adminSettings, [key]: e.target.checked })
                      }
                      className="accent-accent"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Storefront Branding */}
            <div className="bg-surface border border-primary/40 p-6 space-y-4">
              <h2 className="font-display text-base font-semibold text-ink flex items-center gap-2">
                <Settings className="w-4 h-4" />
                <span>Brand & Homepage Copy</span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Brand Name</label>
                  <input
                    type="text"
                    value={adminSettings.brand_name}
                    onChange={(e) =>
                      setAdminSettings({ ...adminSettings, brand_name: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-primary/40 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Tagline</label>
                  <input
                    type="text"
                    value={adminSettings.brand_tagline}
                    onChange={(e) =>
                      setAdminSettings({ ...adminSettings, brand_tagline: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-primary/40 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-muted mb-1">
                    Hero Headline
                  </label>
                  <input
                    type="text"
                    value={adminSettings.hero_title}
                    onChange={(e) =>
                      setAdminSettings({ ...adminSettings, hero_title: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-primary/40 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-muted mb-1">
                    Announcement Banner Text
                  </label>
                  <input
                    type="text"
                    value={adminSettings.promo_banner_text}
                    onChange={(e) =>
                      setAdminSettings({ ...adminSettings, promo_banner_text: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-primary/40 text-sm"
                  />
                </div>
              </div>
            </div>

            {/* SMTP Settings */}
            <div className="bg-surface border border-primary/40 p-6 space-y-4">
              <h2 className="font-display text-base font-semibold text-ink">
                Order Confirmation Email (SMTP)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">SMTP Host</label>
                  <input
                    type="text"
                    value={adminSettings.smtp_host}
                    onChange={(e) =>
                      setAdminSettings({ ...adminSettings, smtp_host: e.target.value })
                    }
                    placeholder="smtp.gmail.com"
                    className="w-full px-3 py-2 border border-primary/40 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">SMTP User</label>
                  <input
                    type="text"
                    value={adminSettings.smtp_user}
                    onChange={(e) =>
                      setAdminSettings({ ...adminSettings, smtp_user: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-primary/40 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">
                    SMTP Password {adminSettings.smtp_has_pass ? '(Saved)' : ''}
                  </label>
                  <input
                    type="password"
                    value={smtpPassInput}
                    onChange={(e) => setSmtpPassInput(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3 py-2 border border-primary/40 text-sm"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="px-6 py-3 bg-accent text-bg text-xs font-semibold hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59]"
            >
              {savingSettings ? 'Saving...' : 'Save Payment & Store Settings'}
            </button>

            {/* Recent Order Confirmation Email Logs */}
            {emailLogs.length > 0 && (
              <div className="bg-surface border border-primary/40 p-6 space-y-3">
                <h3 className="font-display text-sm font-semibold text-ink">
                  Recent Order Email Dispatches
                </h3>
                <div className="divide-y divide-primary/20 text-xs">
                  {emailLogs.slice(0, 8).map((log) => (
                    <div key={log.id} className="py-2.5 flex justify-between gap-4">
                      <div>
                        <p className="font-medium text-ink">{log.subject}</p>
                        <p className="text-muted">To: {log.to_email}</p>
                      </div>
                      <span className="font-mono-tabular text-muted shrink-0">{log.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </form>
        )}

        {/* Admin Login Credentials Card inside Payments & Store */}
        {section === 'payments' && (
          <div className="bg-surface border border-primary/40 p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-ink">
              Update Admin Email &amp; Password
            </h2>
            <p className="text-xs text-muted">
              Signed in as <span className="font-medium text-ink">{user.email}</span>. Update
              your administrator email or password below.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  Current Password *
                </label>
                <div className="relative">
                  <input
                    type={showCurrAdminPass ? 'text' : 'password'}
                    value={currAdminPass}
                    onChange={(e) => setCurrAdminPass(e.target.value)}
                    className="w-full px-3 pr-9 py-2 border border-primary/40 text-sm"
                  />
                  <button
                    type="button"
                    aria-label={showCurrAdminPass ? 'Hide current password' : 'Show current password'}
                    onClick={() => setShowCurrAdminPass((v) => !v)}
                    className="absolute right-0 top-0 h-full px-2.5 flex items-center text-muted hover:text-accent"
                  >
                    {showCurrAdminPass ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  New Admin Email
                </label>
                <input
                  type="email"
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder={user.email}
                  className="w-full px-3 py-2 border border-primary/40 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  New Password (min 6 chars)
                </label>
                <div className="relative">
                  <input
                    type={showNewAdminPass ? 'text' : 'password'}
                    value={newAdminPass}
                    onChange={(e) => setNewAdminPass(e.target.value)}
                    placeholder="Leave blank to keep current"
                    className="w-full px-3 pr-9 py-2 border border-primary/40 text-sm"
                  />
                  <button
                    type="button"
                    aria-label={showNewAdminPass ? 'Hide new password' : 'Show new password'}
                    onClick={() => setShowNewAdminPass((v) => !v)}
                    className="absolute right-0 top-0 h-full px-2.5 flex items-center text-muted hover:text-accent"
                  >
                    {showNewAdminPass ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>
            <button
              type="button"
              disabled={updatingCreds}
              onClick={async () => {
                if (!currAdminPass) {
                  notify('Enter your current password first.', 'error');
                  return;
                }
                setUpdatingCreds(true);
                try {
                  const res = await fetch('/api/admin/credentials', {
                    method: 'PUT',
                    headers: authHeaders,
                    body: JSON.stringify({
                      current_password: currAdminPass,
                      new_email: newAdminEmail,
                      new_password: newAdminPass || undefined,
                    }),
                  });
                  const d = await res.json();
                  if (!res.ok) throw new Error(d.error || 'Failed to update credentials');
                  setAuthSession(d.token, d.user);
                  setCurrAdminPass('');
                  setNewAdminPass('');
                  notify(`Admin credentials updated (${d.user.email}).`, 'success');
                } catch (err) {
                  notify(err instanceof Error ? err.message : 'Update failed', 'error');
                } finally {
                  setUpdatingCreds(false);
                }
              }}
              className="px-5 py-2.5 border border-accent text-xs font-semibold hover:bg-accent hover:text-bg transition-colors whitespace-nowrap shrink-0"
            >
              {updatingCreds ? 'Updating...' : 'Save Admin Credentials'}
            </button>
          </div>
        )}
      </main>

      {editingProduct !== undefined && (
        <AdminProductModal
          product={editingProduct}
          token={token!}
          onClose={() => setEditingProduct(undefined)}
          onSaved={loadAllAdminData}
        />
      )}
    </div>
  );
}
