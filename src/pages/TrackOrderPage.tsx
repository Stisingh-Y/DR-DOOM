import React, { useEffect, useState } from 'react';
import { Check, Package, RotateCcw, Search, Truck } from 'lucide-react';
import type { OrderItem, OrderStatus, PaymentMethod, PaymentStatus, TrackingScan } from '../types';
import { useStore } from '../context/StoreContext';
import { PageBackground } from '../components/PageBackground';

interface TrackOrderPageProps {
  queryString: string;
}

interface TrackedOrder {
  order_number: string;
  customer_name: string;
  city: string;
  state: string;
  pincode: string;
  items: OrderItem[];
  total_amount: number;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  shiprocket_awb: string | null;
  shiprocket_courier_name: string | null;
  shiprocket_tracking: {
    current_status?: string;
    etd?: string;
    track_url?: string;
    scans?: TrackingScan[];
    last_synced_at?: string;
  } | null;
  created_at: string;
}

const STEPS: Array<{ key: OrderStatus[]; label: string }> = [
  { key: ['pending', 'confirmed'], label: 'Order Confirmed' },
  { key: ['processing'], label: 'Packed & Ready' },
  { key: ['shipped'], label: 'Shipped (AWB)' },
  { key: ['in_transit'], label: 'In Transit' },
  { key: ['delivered'], label: 'Delivered' },
];

export function TrackOrderPage({ queryString }: TrackOrderPageProps) {
  const { notify } = useStore();
  const initialOrder = new URLSearchParams(queryString).get('order') || '';

  const [orderNumber, setOrderNumber] = useState(initialOrder);
  const [contact, setContact] = useState('');
  const [awb, setAwb] = useState('');
  const [loading, setLoading] = useState(false);
  const [tracked, setTracked] = useState<TrackedOrder | null>(null);
  const [error, setError] = useState('');

  // Return request modal state
  const [showReturnForm, setShowReturnForm] = useState(false);
  const [returnEmail, setReturnEmail] = useState('');
  const [returnReason, setReturnReason] = useState('Size Exchange');
  const [returnDetails, setReturnDetails] = useState('');
  const [returnSubmitting, setReturnSubmitting] = useState(false);

  const performLookup = async (ord: string, cont: string, awbCode: string) => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (awbCode.trim()) qs.set('awb', awbCode.trim());
      else {
        qs.set('orderNumber', ord.trim());
        if (cont.trim()) qs.set('contact', cont.trim());
      }
      const res = await fetch(`/api/orders/track?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Order not found');
      setTracked(data.order);
    } catch (err) {
      setTracked(null);
      setError(err instanceof Error ? err.message : 'Unable to locate shipment');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialOrder) {
      performLookup(initialOrder, '', '');
    }
  }, [initialOrder]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    performLookup(orderNumber, contact, awb);
  };

  const handleReturnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tracked) return;
    setReturnSubmitting(true);
    try {
      const res = await fetch('/api/returns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_number: tracked.order_number,
          customer_email: returnEmail.trim(),
          reason: returnReason,
          details: returnDetails.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to submit return request');
      notify('Return request submitted. Our team will update you by email.', 'success');
      setShowReturnForm(false);
      performLookup(tracked.order_number, returnEmail, '');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Return submission failed', 'error');
    } finally {
      setReturnSubmitting(false);
    }
  };

  const getStepIndex = (status: OrderStatus): number => {
    const idx = STEPS.findIndex((s) => s.key.includes(status));
    return idx === -1 ? 0 : idx;
  };

  return (
    <PageBackground>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-10">
      <div className="space-y-2 border-b border-primary/40 pb-6">
        <p className="text-xs uppercase tracking-widest text-muted">Shiprocket Live Tracking</p>
        <h1 className="font-display text-3xl font-semibold text-ink">
          Track Your Order
        </h1>
        <p className="text-sm text-muted">
          Enter your order number or Shiprocket AWB tracking code to view live courier updates.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-surface border border-primary/40 p-6 grid grid-cols-1 sm:grid-cols-12 gap-4 items-end"
      >
        <div className="sm:col-span-4">
          <label className="block text-xs font-medium text-muted mb-1">Order Number</label>
          <input
            type="text"
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
            placeholder="e.g. KA-123456-789"
            className="w-full px-3 py-2.5 border border-primary/40 text-sm font-mono-tabular focus:outline-none focus:border-accent"
          />
        </div>
        <div className="sm:col-span-4">
          <label className="block text-xs font-medium text-muted mb-1">
            Email or Phone (Optional)
          </label>
          <input
            type="text"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            placeholder="you@domain.com"
            className="w-full px-3 py-2.5 border border-primary/40 text-sm focus:outline-none focus:border-accent"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-muted mb-1">Or AWB Code</label>
          <input
            type="text"
            value={awb}
            onChange={(e) => setAwb(e.target.value)}
            placeholder="AWB #"
            className="w-full px-3 py-2.5 border border-primary/40 text-sm font-mono-tabular focus:outline-none focus:border-accent"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 bg-accent text-bg text-sm font-medium hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59] flex items-center justify-center gap-1.5"
          >
            <Search className="w-4 h-4" />
            <span>{loading ? '...' : 'Track'}</span>
          </button>
        </div>
      </form>

      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/40 text-sm text-red-300">{error}</div>
      )}

      {tracked && (
        <div className="bg-surface border border-primary/40 p-6 sm:p-8 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-primary/40 pb-6">
            <div>
              <p className="text-xs text-muted">Order Reference</p>
              <h2 className="font-mono-tabular text-xl font-semibold text-ink">
                {tracked.order_number}
              </h2>
              <p className="text-xs text-muted mt-1">
                Destination: {tracked.city}, {tracked.state} - {tracked.pincode}
              </p>
            </div>
            <div className="sm:text-right space-y-1">
              <span className="inline-block px-3 py-1 bg-accent text-bg text-xs font-medium uppercase tracking-wider">
                {tracked.order_status.replace('_', ' ')}
              </span>
              {tracked.shiprocket_awb && (
                <p className="text-xs font-mono-tabular text-muted">
                  AWB: {tracked.shiprocket_awb} ({tracked.shiprocket_courier_name || 'Courier'})
                </p>
              )}
            </div>
          </div>

          {/* Progress Stepper */}
          {tracked.order_status !== 'cancelled' && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {STEPS.map((step, idx) => {
                const activeIdx = getStepIndex(tracked.order_status);
                const done = idx <= activeIdx;
                return (
                  <div
                    key={step.label}
                    className={`p-3 border text-xs ${
                      done
                        ? 'border-accent bg-surface text-ink font-semibold'
                        : 'border-primary/40 text-muted'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 mb-1">
                      <span
                        className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] ${
                          done ? 'bg-accent text-bg' : 'bg-surface text-muted'
                        }`}
                      >
                        {done ? <Check className="w-2.5 h-2.5" /> : idx + 1}
                      </span>
                      <span>Step {idx + 1}</span>
                    </div>
                    <p>{step.label}</p>
                  </div>
                );
              })}
            </div>
          )}

          {/* Live Shiprocket Scan Timeline */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
                <Truck className="w-4 h-4" />
                <span>Courier Activity Timeline</span>
              </h3>
              {tracked.shiprocket_tracking?.etd && (
                <span className="text-xs text-muted font-mono-tabular">
                  ETD: {tracked.shiprocket_tracking.etd}
                </span>
              )}
            </div>

            {tracked.shiprocket_tracking?.scans && tracked.shiprocket_tracking.scans.length > 0 ? (
              <div className="border-t border-primary/40 divide-y divide-primary/20">
                {tracked.shiprocket_tracking.scans.map((scan, idx) => (
                  <div key={idx} className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1 text-xs">
                    <div>
                      <p className="font-medium text-ink">{scan.activity}</p>
                      <p className="text-muted">{scan.location}</p>
                    </div>
                    <span className="font-mono-tabular text-muted">{scan.date}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-4 bg-surface border border-primary/40 text-xs text-muted flex items-center gap-2.5">
                <Package className="w-4 h-4 text-muted shrink-0" />
                <span>
                  {tracked.shiprocket_awb
                    ? 'AWB assigned. Live courier scans will populate once the parcel is picked up.'
                    : 'Your order is confirmed and queued for courier AWB assignment in Shiprocket.'}
                </span>
              </div>
            )}
          </div>

          {/* Items & Return Trigger */}
          <div className="border-t border-primary/40 pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-xs text-muted space-y-1">
              {tracked.items.map((i) => (
                <p key={i.sku}>
                  {i.name} ({i.size} / {i.color}) × {i.quantity}
                </p>
              ))}
            </div>
            {tracked.order_status !== 'cancelled' && tracked.order_status !== 'return_requested' && (
              <button
                type="button"
                onClick={() => setShowReturnForm(!showReturnForm)}
                className="inline-flex items-center gap-1.5 px-4 py-2 border border-primary/40 text-xs font-medium text-ink hover:border-accent self-start"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Request Return / Refund</span>
              </button>
            )}
          </div>

          {showReturnForm && (
            <form
              onSubmit={handleReturnSubmit}
              className="p-5 bg-surface border border-primary/40 space-y-4"
            >
              <h4 className="font-display text-sm font-semibold text-ink">
                Submit Return or Refund Request
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">
                    Order Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={returnEmail}
                    onChange={(e) => setReturnEmail(e.target.value)}
                    placeholder="Email used at checkout"
                    className="w-full px-3 py-2 bg-surface border border-primary/40 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Reason *</label>
                  <select
                    value={returnReason}
                    onChange={(e) => setReturnReason(e.target.value)}
                    className="w-full px-3 py-2 bg-surface border border-primary/40 text-sm"
                  >
                    <option value="Size Exchange">Size Exchange</option>
                    <option value="Fit Not Suitable">Fit Not Suitable</option>
                    <option value="Damaged / Defective">Damaged / Defective Item</option>
                    <option value="Wrong Item Received">Wrong Item Received</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  Additional Details
                </label>
                <textarea
                  rows={2}
                  value={returnDetails}
                  onChange={(e) => setReturnDetails(e.target.value)}
                  className="w-full px-3 py-2 bg-surface border border-primary/40 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={returnSubmitting}
                className="px-5 py-2.5 bg-accent text-bg text-xs font-medium hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59]"
              >
                {returnSubmitting ? 'Submitting...' : 'Submit Return Request'}
              </button>
            </form>
          )}
        </div>
      )}
      </div>
    </PageBackground>
  );
}
