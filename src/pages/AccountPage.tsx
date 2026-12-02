import React, { useEffect, useState } from 'react';
import { LogOut, Package, User as UserIcon } from 'lucide-react';
import type { Order, Product } from '../types';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/ProductCard';
import { PageBackground } from '../components/PageBackground';

interface AccountPageProps {
  navigate: (path: string) => void;
}

export function AccountPage({ navigate }: AccountPageProps) {
  const { user, token, login, register, logout, notify } = useStore();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [tab, setTab] = useState<'orders' | 'wishlist'>('orders');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [wishlistProducts, setWishlistProducts] = useState<Product[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  useEffect(() => {
    if (!token || !user) return;
    setLoadingData(true);
    Promise.all([
      fetch('/api/orders/my', { headers: { Authorization: `Bearer ${token}` } }).then((r) =>
        r.json()
      ),
      fetch('/api/wishlist', { headers: { Authorization: `Bearer ${token}` } }).then((r) =>
        r.json()
      ),
    ])
      .then(([ordData, wishData]) => {
        setOrders(ordData.orders || []);
        setWishlistProducts(wishData.products || []);
      })
      .finally(() => setLoadingData(false));
  }, [token, user]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const loggedUser = await login(email, password);
        notify(`Welcome back, ${loggedUser.name}.`, 'success');
        if (loggedUser.role === 'admin') {
          navigate('/admin');
        }
      } else {
        const regUser = await register({ name, email, phone, password });
        notify(`Account created for ${regUser.name}.`, 'success');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Authentication error', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) {
    return (
      <PageBackground>
        <div className="max-w-md mx-auto px-4 py-16">
        <div className="bg-surface border border-primary/40 p-8 space-y-6">
          <div className="flex border-b border-primary/40">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`flex-1 pb-3 text-sm font-semibold border-b-2 transition-colors ${
                mode === 'login'
                  ? 'border-accent text-ink'
                  : 'border-transparent text-muted'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`flex-1 pb-3 text-sm font-semibold border-b-2 transition-colors ${
                mode === 'register'
                  ? 'border-accent text-ink'
                  : 'border-transparent text-muted'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleAuth} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-primary/40 text-sm focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98XXXXXXXX"
                    className="w-full px-3.5 py-2.5 border border-primary/40 text-sm focus:outline-none focus:border-accent"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-muted mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-primary/40 text-sm focus:outline-none focus:border-accent"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-muted mb-1">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-primary/40 text-sm focus:outline-none focus:border-accent"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 bg-accent text-bg text-sm font-semibold hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59] transition-colors"
            >
              {submitting
                ? 'Please wait...'
                : mode === 'login'
                ? 'Sign In'
                : 'Create Account'}
            </button>
          </form>
        </div>
        </div>
      </PageBackground>
    );
  }

  return (
    <PageBackground>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-primary/40 pb-6">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 bg-accent text-bg flex items-center justify-center">
            <UserIcon className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-semibold text-ink">{user.name}</h1>
            <p className="text-xs text-muted">
              {user.email} {user.phone ? `· ${user.phone}` : ''}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {user.role === 'admin' && (
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="px-4 py-2 bg-accent text-bg text-xs font-medium"
            >
              Open Admin Dashboard
            </button>
          )}
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 px-4 py-2 border border-primary/40 text-xs font-medium text-ink hover:border-accent"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      <div className="flex gap-6 border-b border-primary/40">
        <button
          type="button"
          onClick={() => setTab('orders')}
          className={`pb-3 text-sm font-medium border-b-2 transition-colors ${
            tab === 'orders'
              ? 'border-accent text-ink'
              : 'border-transparent text-muted'
          }`}
        >
          My Orders ({orders.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('wishlist')}
          className={`pb-3 text-sm font-medium border-b-2 transition-colors ${
            tab === 'wishlist'
              ? 'border-accent text-ink'
              : 'border-transparent text-muted'
          }`}
        >
          Saved Wishlist ({wishlistProducts.length})
        </button>
      </div>

      {loadingData ? (
        <p className="text-sm text-muted">Loading your studio records...</p>
      ) : tab === 'orders' ? (
        orders.length === 0 ? (
          <div className="py-16 text-center border border-primary/40 bg-surface space-y-3">
            <Package className="w-8 h-8 text-muted/70 mx-auto" />
            <p className="text-sm font-medium text-ink">No orders placed yet</p>
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="px-5 py-2.5 bg-accent text-bg text-xs font-medium"
            >
              Explore Catalog
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((ord) => (
              <div key={ord.id} className="bg-surface border border-primary/40 p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-primary/20 pb-4">
                  <div>
                    <p className="font-mono-tabular text-sm font-semibold text-ink">
                      {ord.order_number}
                    </p>
                    <p className="text-xs text-muted">
                      Placed on {ord.created_at.slice(0, 10)} · {ord.payment_method.toUpperCase()}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-xs font-medium uppercase px-2.5 py-1 bg-surface text-ink">
                      {ord.order_status.replace('_', ' ')}
                    </span>
                    <span className="font-mono-tabular text-sm font-semibold">
                      ₹{ord.total_amount.toLocaleString('en-IN')}
                    </span>
                    <button
                      type="button"
                      onClick={() => navigate(`/track-order?order=${ord.order_number}`)}
                      className="px-3 py-1.5 border border-accent text-xs font-medium hover:bg-accent hover:text-bg transition-colors"
                    >
                      Track / Return
                    </button>
                  </div>
                </div>
                <div className="text-xs text-muted space-y-1">
                  {ord.items.map((item) => (
                    <p key={item.sku}>
                      {item.name} — Size {item.size} · {item.color} × {item.quantity}
                    </p>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )
      ) : wishlistProducts.length === 0 ? (
        <div className="py-16 text-center border border-primary/40 bg-surface space-y-3">
          <p className="text-sm font-medium text-ink">Your wishlist is empty</p>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="px-5 py-2.5 bg-accent text-bg text-xs font-medium"
          >
            Browse Pieces
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-8 sm:gap-x-8 sm:gap-y-12">
          {wishlistProducts.map((p) => (
            <ProductCard key={p.id} product={p} navigate={navigate} />
          ))}
        </div>
      )}
      </div>
    </PageBackground>
  );
}
