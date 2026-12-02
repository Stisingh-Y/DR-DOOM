import React, { useState } from 'react';
import { Mail, MapPin, Phone } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { PageBackground } from '../components/PageBackground';

export function ContactPage() {
  const { settings, notify } = useStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSent(true);
    notify('Message received. Our support team will reply within 24 hours.', 'success');
    setName('');
    setEmail('');
    setMessage('');
  };

  return (
    <PageBackground>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="border-b border-primary/40 pb-6 mb-10">
        <p className="text-xs uppercase tracking-widest text-muted mb-2">Studio Support</p>
        <h1 className="font-display text-3xl font-semibold text-ink">Contact Us</h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
        <div className="md:col-span-5 space-y-6 text-sm">
          <p className="text-muted leading-relaxed">
            Questions about sizing, bulk studio orders, Shiprocket dispatch, or returns? Reach our
            team directly Monday through Saturday, 10:00 AM – 7:00 PM IST.
          </p>
          <div className="space-y-4 pt-2">
            <div className="flex items-start gap-3">
              <Mail className="w-4 h-4 text-ink mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-semibold uppercase text-muted">Email</p>
                <p className="font-medium text-ink">
                  {settings?.support_email || 'care@koraatelier.in'}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Phone className="w-4 h-4 text-ink mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-semibold uppercase text-muted">Phone</p>
                <p className="font-medium font-mono-tabular text-ink">
                  {settings?.support_phone || '+91 98200 00000'}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <MapPin className="w-4 h-4 text-ink mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-semibold uppercase text-muted">Studio Address</p>
                <p className="text-muted">
                  {settings?.store_address || 'Studio 14, Lower Parel, Mumbai 400013, India'}
                </p>
              </div>
            </div>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="md:col-span-7 bg-surface border border-primary/40 p-6 sm:p-8 space-y-4"
        >
          {sent && (
            <div className="p-3 bg-accent/10 border border-accent/40 text-xs text-accent">
              Thank you for writing to us. We will respond shortly.
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Full Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-primary/40 text-sm focus:outline-none focus:border-accent"
            />
          </div>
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
            <label className="block text-xs font-medium text-muted mb-1">Message</label>
            <textarea
              rows={4}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-primary/40 text-sm focus:outline-none focus:border-accent"
            />
          </div>
          <button
            type="submit"
            className="px-6 py-3 bg-accent text-bg text-sm font-medium hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59]"
          >
            Send Inquiry
          </button>
        </form>
      </div>
      </div>
    </PageBackground>
  );
}

export function PolicyPage({
  type,
}: {
  type: 'privacy' | 'terms' | 'shipping' | 'refund';
}) {
  const { settings } = useStore();
  const brand = settings?.brand_name || 'DOOMSDAY';
  const email = settings?.support_email || 'care@koraatelier.in';

  const content: Record<
    typeof type,
    { title: string; subtitle: string; sections: Array<{ heading: string; body: string }> }
  > = {
    privacy: {
      title: 'Privacy Policy',
      subtitle: `How ${brand} collects, protects, and uses your personal data.`,
      sections: [
        {
          heading: '1. Information We Collect',
          body: `When you place an order or register an account with ${brand}, we collect your name, mobile number, email address, and shipping PIN code solely to fulfill orders, dispatch Shiprocket courier updates, and process returns.`,
        },
        {
          heading: '2. Payment Security',
          body: 'All online payments (UPI, Credit/Debit Cards, Net Banking, Wallets) are processed securely via Razorpay PCI-DSS compliant checkout. We never store your card numbers or UPI PINs on our servers.',
        },
        {
          heading: '3. Data Sharing & Courier Fulfillment',
          body: 'Your delivery address and phone number are shared strictly with our shipping partners (Shiprocket and assigned courier carriers) to complete doorstep delivery and send SMS/email tracking alerts.',
        },
        {
          heading: '4. Contact for Privacy Requests',
          body: `To request deletion or export of your account records, write to ${email}.`,
        },
      ],
    },
    terms: {
      title: 'Terms & Conditions',
      subtitle: `Standard terms governing purchases from ${brand}.`,
      sections: [
        {
          heading: '1. Pricing & Taxes',
          body: 'All garment prices displayed in INR (₹) are inclusive of applicable Indian GST. Promotional discount coupons are subject to minimum order thresholds and validity windows.',
        },
        {
          heading: '2. Order Confirmation & Cancellation',
          body: 'Orders are confirmed strictly upon successful Razorpay prepaid payment verification. Orders may be cancelled prior to courier pickup from our studio.',
        },
        {
          heading: '3. Governing Law',
          body: 'These terms are governed by the laws of India, with exclusive jurisdiction in Mumbai courts.',
        },
      ],
    },
    shipping: {
      title: 'Shipping Policy',
      subtitle: 'Pan-India dispatch timelines, courier partners, and tracking.',
      sections: [
        {
          heading: '1. Dispatch & Courier Partners',
          body: 'Confirmed orders are packed within 24 business hours and dispatched via Shiprocket through leading Indian courier networks (Delhivery, Bluedart, Xpressbees, DTDC) based on fastest serviceability to your PIN code.',
        },
        {
          heading: '2. Delivery Timelines',
          body: 'Metro cities typically receive parcels within 2–4 business days; rest of India PIN codes within 4–7 business days. Live AWB tracking is available immediately on the Track Order page.',
        },
        {
          heading: '3. Shipping Charges & Prepaid Dispatch',
          body: `Orders above ₹${(settings?.free_shipping_threshold ?? 1999).toLocaleString('en-IN')} qualify for complimentary shipping. All shipments are dispatched strictly as Prepaid parcels after Razorpay payment confirmation.`,
        },
      ],
    },
    refund: {
      title: 'Return & Refund Policy',
      subtitle: '7-day size exchanges, reverse pickups, and refund timelines.',
      sections: [
        {
          heading: '1. 7-Day Return Window',
          body: 'Unworn, unwashed T-shirts with original tags intact are eligible for a return or size exchange within 7 days of delivery.',
        },
        {
          heading: '2. Submitting a Request',
          body: 'Visit the Track Order page, look up your order number, and click Request Return / Refund. Our team schedules a reverse pickup directly to your address.',
        },
        {
          heading: '3. Refund Processing',
          body: 'All prepaid orders are refunded directly to the original UPI ID, card, or bank account within 5–7 business days after quality check.',
        },
      ],
    },
  };

  const page = content[type];

  return (
    <PageBackground>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-10">
      <div className="border-b border-primary/40 pb-6">
        <p className="text-xs uppercase tracking-widest text-muted mb-2">Legal & Care</p>
        <h1 className="font-display text-3xl font-semibold text-ink">{page.title}</h1>
        <p className="text-sm text-muted mt-2">{page.subtitle}</p>
      </div>

      <div className="space-y-8">
        {page.sections.map((sec) => (
          <section key={sec.heading} className="space-y-2">
            <h2 className="font-display text-lg font-semibold text-ink">{sec.heading}</h2>
            <p className="text-sm text-muted leading-relaxed">{sec.body}</p>
          </section>
        ))}
      </div>
      </div>
    </PageBackground>
  );
}
