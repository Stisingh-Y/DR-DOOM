import React, { useEffect, useState } from 'react';
import { CheckCircle2, Lock, Tag, Truck } from 'lucide-react';
import type { CourierOption, Order, PaymentMethod } from '../types';
import { useStore } from '../context/StoreContext';
import { PageBackground } from '../components/PageBackground';

interface CheckoutPageProps {
  navigate: (path: string) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

const INDIAN_STATES = [
  'Andhra Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Tamil Nadu',
  'Telangana',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
];

export function CheckoutPage({ navigate }: CheckoutPageProps) {
  const { cart, cartSubtotal, clearCart, settings, user, token, notify } = useStore();

  const [fullName, setFullName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [email, setEmail] = useState(user?.email || '');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('Maharashtra');
  const [pincode, setPincode] = useState('');

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discount_amount: number;
  } | null>(null);
  const [couponLoading, setCouponLoading] = useState(false);

  const [shippingCharge, setShippingCharge] = useState<number>(
    cartSubtotal >= (settings?.free_shipping_threshold ?? 1999)
      ? 0
      : settings?.flat_shipping_rate ?? 99
  );
  const [couriers, setCouriers] = useState<CourierOption[]>([]);
  const [selectedCourierId, setSelectedCourierId] = useState<number | undefined>();
  const [shippingNote, setShippingNote] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [confirmationMeta, setConfirmationMeta] = useState<{
    emailSent?: boolean;
    shiprocketSynced?: boolean;
    shiprocketError?: string;
  }>({});

  useEffect(() => {
    if (user) {
      if (!fullName) setFullName(user.name);
      if (!email) setEmail(user.email);
      if (!phone && user.phone) setPhone(user.phone);
    }
  }, [user]);

  // Live Shiprocket prepaid shipping calculation whenever 6-digit PIN changes
  useEffect(() => {
    const cleanPin = pincode.trim();
    const freeThreshold = settings?.free_shipping_threshold ?? 1999;
    const flatRate = settings?.flat_shipping_rate ?? 99;
    const discountedSub = Math.max(0, cartSubtotal - (appliedCoupon?.discount_amount ?? 0));

    if (!/^\d{6}$/.test(cleanPin)) {
      setShippingCharge(discountedSub >= freeThreshold ? 0 : flatRate);
      setCouriers([]);
      setShippingNote('');
      return;
    }

    const totalWeight = cart.reduce((s, i) => s + (i.weight_kg || 0.35) * i.quantity, 0);
    fetch('/api/shipping/calculate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pincode: cleanPin,
        weight: totalWeight,
        subtotal: discountedSub,
      }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (typeof data.shipping_charge === 'number') {
          setShippingCharge(data.shipping_charge);
        }
        if (Array.isArray(data.couriers) && data.couriers.length > 0) {
          setCouriers(data.couriers);
          const recId =
            data.recommended_courier?.courier_company_id || data.couriers[0].courier_company_id;
          setSelectedCourierId(recId);
          setShippingNote('');
        } else {
          setCouriers([]);
          setShippingNote(data.message || '');
        }
      })
      .catch(() => {
        // retain store flat shipping fallback
      });
  }, [pincode, cartSubtotal, appliedCoupon, cart, settings]);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponInput.trim()) return;
    setCouponLoading(true);
    try {
      const res = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: couponInput.trim(), subtotal: cartSubtotal }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invalid coupon');
      setAppliedCoupon({ code: data.code, discount_amount: data.discount_amount });
      notify(`Coupon ${data.code} applied.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Coupon failed', 'error');
    } finally {
      setCouponLoading(false);
    }
  };

  const discountAmount = appliedCoupon?.discount_amount ?? 0;
  const grandTotal = Math.max(1, cartSubtotal - discountAmount + shippingCharge);

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    if (!/^\d{6}$/.test(pincode.trim())) {
      notify('Enter a valid 6-digit Indian PIN code.', 'error');
      return;
    }

    setPlacingOrder(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch('/api/checkout/create-order', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          customer_name: fullName,
          customer_email: email,
          customer_phone: phone,
          shipping_address: address,
          city,
          state,
          pincode,
          items: cart.map((c) => ({
            productId: c.productId,
            size: c.size,
            color: c.color,
            quantity: c.quantity,
          })),
          coupon_code: appliedCoupon?.code || null,
          payment_method: paymentMethod,
          selected_courier_id: selectedCourierId,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to initiate payment');

      if (!window.Razorpay) {
        throw new Error(
          'Razorpay payment script could not load. Please disable content blockers and try again.'
        );
      }

      const rzp = new window.Razorpay({
        key: data.razorpay.keyId,
        amount: data.razorpay.amountPaise,
        currency: data.razorpay.currency,
        name: settings?.brand_name || 'DOOMSDAY',
        description: `Prepaid Order ${data.order.order_number}`,
        order_id: data.razorpay.razorpayOrderId,
        prefill: {
          name: fullName,
          email,
          contact: phone,
          method: paymentMethod,
        },
        theme: { color: '#0F7A4A' },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verifyRes = await fetch('/api/checkout/verify-payment', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                orderId: data.order.id,
                ...response,
              }),
            });
            const verifyData = await verifyRes.json();
            if (!verifyRes.ok) throw new Error(verifyData.error || 'Payment verification failed');
            clearCart();
            setConfirmedOrder(verifyData.order);
            setConfirmationMeta({
              emailSent: verifyData.email_status?.sent,
              shiprocketSynced: verifyData.shiprocket_sync?.success,
              shiprocketError: verifyData.shiprocket_sync?.error,
            });
            notify(`Payment verified. Order ${verifyData.order.order_number} confirmed.`, 'success');
          } catch (vErr) {
            notify(vErr instanceof Error ? vErr.message : 'Payment verification failed', 'error');
          } finally {
            setPlacingOrder(false);
          }
        },
        modal: {
          ondismiss: () => {
            setPlacingOrder(false);
            notify('Payment was cancelled before completion. Order not confirmed.', 'info');
          },
        },
      });
      rzp.open();
    } catch (err) {
      setPlacingOrder(false);
      notify(err instanceof Error ? err.message : 'Checkout error', 'error');
    }
  };

  if (confirmedOrder) {
    return (
      <PageBackground>
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-surface border border-primary/40 p-8 sm:p-10 space-y-6">
          <div className="flex items-start gap-4">
            <CheckCircle2 className="w-8 h-8 text-accent shrink-0 mt-0.5" />
            <div>
              <p className="text-xs uppercase tracking-widest text-muted">
                Prepaid Order Confirmed
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink mt-1">
                Thank you, {confirmedOrder.customer_name}.
              </h1>
              <p className="text-sm text-muted mt-1">
                Order{' '}
                <span className="font-mono-tabular font-semibold text-ink">
                  {confirmedOrder.order_number}
                </span>{' '}
                is paid and confirmed. A confirmation email has been dispatched to{' '}
                <span className="font-medium text-ink">{confirmedOrder.customer_email}</span>.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 bg-surface border border-primary/40 text-xs">
            <div>
              <p className="text-muted">Payment Mode</p>
              <p className="font-medium text-ink uppercase mt-0.5">
                PREPAID · {confirmedOrder.payment_method}
              </p>
            </div>
            <div>
              <p className="text-muted">Total Paid</p>
              <p className="font-mono-tabular font-semibold text-ink mt-0.5">
                ₹{confirmedOrder.total_amount.toLocaleString('en-IN')}
              </p>
            </div>
            <div>
              <p className="text-muted">Shiprocket Dispatch</p>
              <p className="font-medium text-ink mt-0.5">
                {confirmedOrder.shiprocket_order_id
                  ? `Synced (#${confirmedOrder.shiprocket_order_id})`
                  : confirmationMeta.shiprocketError
                  ? 'Queued for Admin Sync'
                  : 'Preparing Prepaid Shipment'}
              </p>
            </div>
          </div>

          <div className="divide-y divide-primary/20 border-t border-b border-primary/40">
            {confirmedOrder.items.map((item) => (
              <div key={item.sku} className="py-3 flex items-center justify-between text-sm">
                <div>
                  <p className="font-medium text-ink">{item.name}</p>
                  <p className="text-xs text-muted">
                    Size {item.size} · {item.color} · Qty {item.quantity}
                  </p>
                </div>
                <span className="font-mono-tabular font-medium">
                  ₹{(item.unit_price * item.quantity).toLocaleString('en-IN')}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate(`/track-order?order=${confirmedOrder.order_number}`)}
              className="px-6 py-3 bg-accent text-bg text-sm font-medium hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59]"
            >
              Track Shipment Live
            </button>
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="px-6 py-3 border border-primary/40 text-sm font-medium text-ink hover:border-accent"
            >
              Continue Shopping
            </button>
          </div>
        </div>
        </div>
      </PageBackground>
    );
  }

  if (cart.length === 0) {
    return (
      <PageBackground>
        <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
          <h1 className="font-display text-2xl font-semibold text-ink">Your bag is empty</h1>
          <p className="text-sm text-muted">
            Add T-shirts to your shopping bag before proceeding to checkout.
          </p>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="px-6 py-3 bg-accent text-bg text-sm font-medium"
          >
            Browse T-Shirts
          </button>
        </div>
      </PageBackground>
    );
  }

  const paymentOptions: Array<{
    id: PaymentMethod;
    label: string;
    sub: string;
    enabled: boolean;
  }> = [
    {
      id: 'upi',
      label: 'UPI (Google Pay, PhonePe, Paytm, BHIM)',
      sub: 'Instant UPI intent or QR payment via Razorpay',
      enabled: settings?.upi_enabled !== false,
    },
    {
      id: 'card',
      label: 'Credit / Debit Card',
      sub: 'Visa, Mastercard, RuPay, Amex via Razorpay',
      enabled: settings?.card_enabled !== false,
    },
    {
      id: 'netbanking',
      label: 'Net Banking',
      sub: 'HDFC, ICICI, SBI, Axis & all major Indian banks',
      enabled: settings?.netbanking_enabled !== false,
    },
    {
      id: 'wallet',
      label: 'Paytm & Mobile Wallets',
      sub: 'Paytm, PhonePe Wallet, Mobikwik via Razorpay',
      enabled: settings?.wallet_enabled !== false,
    },
  ];

  return (
    <PageBackground>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="pb-8 border-b border-primary/40 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-widest text-muted mb-1 truncate">
            {user ? `Signed in as ${user.email}` : 'Guest Checkout'} · Prepaid Only
          </p>
          <h1 className="font-display text-3xl font-semibold text-ink">Checkout</h1>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted shrink-0">
          <Lock className="w-3.5 h-3.5" />
          <span>Razorpay Secured</span>
        </div>
      </div>

      <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-12 pt-10">
        {/* Left: Delivery & Prepaid Payment */}
        <div className="lg:col-span-7 space-y-10">
          <section className="space-y-5">
            <h2 className="font-display text-lg font-semibold text-ink">
              1. Customer & Delivery Address
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-muted mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-surface border border-primary/40 text-sm focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  Mobile Number *
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98XXXXXXXX"
                  className="w-full px-3.5 py-2.5 bg-surface border border-primary/40 text-sm font-mono-tabular focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="w-full px-3.5 py-2.5 bg-surface border border-primary/40 text-sm focus:outline-none focus:border-accent"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-muted mb-1">
                  Complete Delivery Address *
                </label>
                <textarea
                  rows={2}
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="House/Flat No., Building, Street, Landmark"
                  className="w-full px-3.5 py-2.5 bg-surface border border-primary/40 text-sm focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">City *</label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-surface border border-primary/40 text-sm focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">State *</label>
                <select
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-surface border border-primary/40 text-sm focus:outline-none focus:border-accent"
                >
                  {INDIAN_STATES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  6-Digit PIN Code *
                </label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                  placeholder="400001"
                  className="w-full px-3.5 py-2.5 bg-surface border border-primary/40 text-sm font-mono-tabular focus:outline-none focus:border-accent"
                />
              </div>
            </div>

            {couriers.length > 0 && (
              <div className="p-4 bg-surface border border-primary/40 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
                  <Truck className="w-4 h-4" />
                  <span>Select Shiprocket Prepaid Courier</span>
                </div>
                <div className="space-y-2">
                  {couriers.map((c) => (
                    <label
                      key={c.courier_company_id}
                      className="flex items-center justify-between p-2.5 bg-surface border border-primary/40 cursor-pointer text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="radio"
                          name="courier"
                          checked={selectedCourierId === c.courier_company_id}
                          onChange={() => {
                            setSelectedCourierId(c.courier_company_id);
                            const discountedSub = Math.max(0, cartSubtotal - discountAmount);
                            setShippingCharge(
                              discountedSub >= (settings?.free_shipping_threshold ?? 1999)
                                ? 0
                                : Math.round(c.rate)
                            );
                          }}
                          className="accent-accent"
                        />
                        <span className="font-medium text-ink">{c.courier_name}</span>
                        <span className="text-muted">
                          · Est. {c.etd || `${c.estimated_delivery_days} days`}
                        </span>
                      </div>
                      <span className="font-mono-tabular font-semibold">
                        ₹{Math.round(c.rate)}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            {shippingNote && <p className="text-xs text-muted">{shippingNote}</p>}
          </section>

          {/* Prepaid Payment Methods via Razorpay */}
          <section className="space-y-4 border-t border-primary/40 pt-8">
            <h2 className="font-display text-lg font-semibold text-ink">
              2. Prepaid Online Payment (Razorpay)
            </h2>
            {!settings?.razorpay_configured && (
              <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/40 px-3.5 py-2.5">
                Razorpay Key ID and Key Secret must be saved in Admin &gt; Payments &amp; Store
                before prepaid checkout can be completed.
              </p>
            )}
            <div className="space-y-2.5">
              {paymentOptions
                .filter((opt) => opt.enabled)
                .map((opt) => (
                  <label
                    key={opt.id}
                    className={`flex items-start gap-3 p-4 border cursor-pointer transition-colors ${
                      paymentMethod === opt.id
                        ? 'border-accent bg-surface'
                        : 'border-primary/40 bg-surface hover:border-accent'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === opt.id}
                      onChange={() => setPaymentMethod(opt.id)}
                      className="mt-1 accent-accent"
                    />
                    <div>
                      <p className="text-sm font-medium text-ink">{opt.label}</p>
                      <p className="text-xs text-muted mt-0.5">{opt.sub}</p>
                    </div>
                  </label>
                ))}
            </div>
          </section>
        </div>

        {/* Right: Sticky Order Summary */}
        <aside className="lg:col-span-5">
          <div className="bg-surface border border-primary/40 p-6 sm:p-8 lg:sticky lg:top-24 space-y-6">
            <h2 className="font-display text-lg font-semibold text-ink">Order Summary</h2>

            <div className="divide-y divide-primary/20 max-h-72 overflow-y-auto pr-1">
              {cart.map((item) => {
                const price = item.discount_price ?? item.price;
                return (
                  <div key={item.sku} className="py-3 flex gap-3.5 items-center">
                    <img
                      src={item.image}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      decoding="async"
                      className="w-14 h-14 object-cover bg-surface border border-primary/40 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-ink truncate">{item.name}</p>
                      <p className="text-xs text-muted">
                        {item.size} · {item.color} · Qty {item.quantity}
                      </p>
                    </div>
                    <span className="text-sm font-mono-tabular font-medium text-ink">
                      ₹{(price * item.quantity).toLocaleString('en-IN')}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Coupon */}
            <div className="pt-2 border-t border-primary/40">
              <label className="block text-xs font-medium text-muted mb-2">
                Discount Coupon
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Tag className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Enter coupon code"
                    className="w-full pl-8 pr-3 py-2 border border-primary/40 text-xs font-mono-tabular uppercase focus:outline-none focus:border-accent"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleApplyCoupon}
                  disabled={couponLoading}
                  className="px-4 py-2 bg-accent text-bg text-xs font-medium hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59]"
                >
                  {couponLoading ? '...' : 'Apply'}
                </button>
              </div>
              {appliedCoupon && (
                <div className="flex items-center justify-between text-xs text-accent mt-2">
                  <span>Applied: {appliedCoupon.code}</span>
                  <button
                    type="button"
                    onClick={() => setAppliedCoupon(null)}
                    className="underline text-muted"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>

            {/* Totals */}
            <div className="space-y-2.5 text-sm border-t border-primary/40 pt-4">
              <div className="flex justify-between text-muted">
                <span>Subtotal</span>
                <span className="font-mono-tabular">₹{cartSubtotal.toLocaleString('en-IN')}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-accent">
                  <span>Discount ({appliedCoupon?.code})</span>
                  <span className="font-mono-tabular">
                    -₹{discountAmount.toLocaleString('en-IN')}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-muted">
                <span>Prepaid Shipping</span>
                <span className="font-mono-tabular">
                  {shippingCharge === 0 ? 'FREE' : `₹${shippingCharge.toLocaleString('en-IN')}`}
                </span>
              </div>
              <div className="flex justify-between text-base font-semibold text-ink border-t border-primary/40 pt-3">
                <span>Total Payable</span>
                <span className="font-mono-tabular">₹{grandTotal.toLocaleString('en-IN')}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={placingOrder}
              className="w-full py-4 bg-accent text-bg text-sm font-semibold hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59] transition-colors disabled:opacity-60"
            >
              {placingOrder
                ? 'Opening Razorpay Checkout...'
                : `Pay ₹${grandTotal.toLocaleString('en-IN')} Securely`}
            </button>
          </div>
        </aside>
      </form>
      </div>
    </PageBackground>
  );
}
