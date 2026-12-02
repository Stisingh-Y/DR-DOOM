import React from 'react';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';

interface CartDrawerProps {
  navigate: (path: string) => void;
}

export function CartDrawer({ navigate }: CartDrawerProps) {
  const {
    cart,
    cartOpen,
    setCartOpen,
    updateCartQty,
    removeFromCart,
    cartSubtotal,
    settings,
  } = useStore();

  if (!cartOpen) return null;

  const freeThreshold = settings?.free_shipping_threshold ?? 1999;
  const flatRate = settings?.flat_shipping_rate ?? 99;
  const remainingForFree = Math.max(0, freeThreshold - cartSubtotal);
  const progress = Math.min(100, (cartSubtotal / Math.max(1, freeThreshold)) * 100);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        onClick={() => setCartOpen(false)}
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px] transition-opacity"
      />
      <aside className="cart-drawer relative z-10 w-full max-w-md bg-surface h-full flex flex-col border-l border-primary/40 shadow-2xl">
        <div className="px-6 py-5 border-b border-primary/40 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-4 h-4 text-ink" />
            <h2 className="font-display text-base font-semibold text-ink">
              Shopping Bag ({cart.reduce((s, i) => s + i.quantity, 0)})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setCartOpen(false)}
            aria-label="Close shopping bag"
            className="p-1.5 text-muted hover:text-accent"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Free Shipping Bar */}
        <div className="px-6 py-3 bg-surface border-b border-primary/40">
          <p className="text-xs text-muted mb-2">
            {remainingForFree === 0 ? (
              <span className="font-medium text-ink">
                Complimentary pan-India shipping unlocked.
              </span>
            ) : (
              <>
                Add{' '}
                <span className="font-mono-tabular font-semibold text-ink">
                  ₹{remainingForFree.toLocaleString('en-IN')}
                </span>{' '}
                more for complimentary shipping.
              </>
            )}
          </p>
          <div className="w-full h-1 bg-bg overflow-hidden">
            <div
              className="h-full bg-accent transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        {/* Items */}
        <div className="flex-1 overflow-y-auto px-6 divide-y divide-primary/20">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-16">
              <ShoppingBag className="w-10 h-10 text-muted/70 mb-3 stroke-[1.25]" />
              <p className="text-sm font-medium text-ink">Your shopping bag is empty</p>
              <p className="text-xs text-muted mt-1 max-w-xs">
                Explore our heavyweight cotton T-shirts and add your preferred size.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCartOpen(false);
                  navigate('/shop');
                }}
                className="mt-6 px-5 py-2.5 bg-accent text-bg text-xs font-medium hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59]"
              >
                Explore Collection
              </button>
            </div>
          ) : (
            cart.map((item) => {
              const unitPrice = item.discount_price ?? item.price;
              return (
                <div key={item.sku} className="py-5 flex gap-4">
                  <img
                    src={item.image}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    decoding="async"
                    className="w-20 h-20 object-cover bg-surface border border-primary/40 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <a
                        href={`/product/${item.slug}`}
                        onClick={(e) => {
                          e.preventDefault();
                          setCartOpen(false);
                          navigate(`/product/${item.slug}`);
                        }}
                        className="text-sm font-medium text-ink hover:underline truncate"
                      >
                        {item.name}
                      </a>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.sku)}
                        aria-label={`Remove ${item.name}`}
                        className="text-muted hover:text-red-400 p-0.5"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-xs text-muted mt-0.5">
                      Size {item.size} · {item.color}
                    </p>
                    <div className="mt-3 flex items-center justify-between">
                      <div className="inline-flex items-center border border-primary/40">
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.sku, item.quantity - 1)}
                          aria-label="Decrease quantity"
                          className="p-1.5 text-muted hover:text-accent"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-3 text-xs font-mono-tabular font-medium">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.sku, item.quantity + 1)}
                          aria-label="Increase quantity"
                          className="p-1.5 text-muted hover:text-accent"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <span className="text-sm font-mono-tabular font-semibold text-ink">
                        ₹{(unitPrice * item.quantity).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        {cart.length > 0 && (
          <div className="p-6 border-t border-primary/40 bg-surface space-y-3">
            <div className="flex items-center justify-between text-xs text-muted">
              <span>Estimated Shipping</span>
              <span className="font-mono-tabular">
                {remainingForFree === 0 ? 'FREE' : `₹${flatRate}`}
              </span>
            </div>
            <div className="flex items-center justify-between text-base font-semibold text-ink">
              <span>Subtotal</span>
              <span className="font-mono-tabular">₹{cartSubtotal.toLocaleString('en-IN')}</span>
            </div>
            <p className="text-[11px] text-muted">
              Coupons & exact courier rates calculated at checkout.
            </p>
            <button
              type="button"
              onClick={() => {
                setCartOpen(false);
                navigate('/checkout');
              }}
              className="w-full py-3.5 bg-accent text-bg text-sm font-medium hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59] transition-colors"
            >
              Proceed to Checkout
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
