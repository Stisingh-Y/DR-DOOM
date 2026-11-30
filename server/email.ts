import nodemailer from 'nodemailer';
import { db, decryptSecret, getAllSettingsMap } from './db.js';
import type { Order } from '../src/types.js';

export async function sendOrderConfirmationEmail(order: Order): Promise<{
  sent: boolean;
  mode: 'smtp' | 'logged';
  error?: string;
}> {
  const settings = getAllSettingsMap();
  const brandName = settings.brand_name || 'DOOMSDAY';
  const subject = `${brandName} — Prepaid Order ${order.order_number} Confirmed`;

  const itemsText = order.items
    .map(
      (i) =>
        `• ${i.name} (${i.size} / ${i.color}) × ${i.quantity} — ₹${(i.unit_price * i.quantity).toLocaleString('en-IN')}`
    )
    .join('\n');

  const textBody = `Hello ${order.customer_name},

Thank you for your prepaid order with ${brandName}.

Order Number: ${order.order_number}
Payment Mode: PREPAID (${order.payment_method.toUpperCase()} via Razorpay)
Payment ID: ${order.razorpay_payment_id || 'Verified'}
Total Paid: ₹${order.total_amount.toLocaleString('en-IN')}

Items:
${itemsText}

Shipping Address:
${order.shipping_address}
${order.city}, ${order.state} - ${order.pincode}

You can track your live shipment anytime on our Track Order page using your order number ${order.order_number}.

Warm regards,
${brandName}`;

  const smtpPass = decryptSecret(settings.smtp_pass_enc);
  if (settings.smtp_host && settings.smtp_user && smtpPass) {
    try {
      const transporter = nodemailer.createTransport({
        host: settings.smtp_host,
        port: Number(settings.smtp_port || 587),
        secure: Number(settings.smtp_port) === 465,
        auth: {
          user: settings.smtp_user,
          pass: smtpPass,
        },
      });

      await transporter.sendMail({
        from: settings.smtp_from || settings.smtp_user,
        to: order.customer_email,
        subject,
        text: textBody,
      });

      db.prepare(
        'INSERT INTO email_logs (to_email, subject, body_preview, status) VALUES (?, ?, ?, ?)'
      ).run(order.customer_email, subject, textBody.slice(0, 320), 'sent');

      return { sent: true, mode: 'smtp' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'SMTP error';
      db.prepare(
        'INSERT INTO email_logs (to_email, subject, body_preview, status) VALUES (?, ?, ?, ?)'
      ).run(order.customer_email, subject, textBody.slice(0, 320), `failed: ${msg}`);
      return { sent: false, mode: 'logged', error: msg };
    }
  }

  db.prepare(
    'INSERT INTO email_logs (to_email, subject, body_preview, status) VALUES (?, ?, ?, ?)'
  ).run(order.customer_email, subject, textBody.slice(0, 320), 'queued_smtp_unconfigured');

  return { sent: false, mode: 'logged' };
}
