import { db, decryptSecret, getAllSettingsMap, getSetting, setSetting } from './db.js';
import type { CourierOption, Order, OrderStatus } from '../src/types.js';

const SHIPROCKET_BASE = 'https://apiv2.shiprocket.in/v1/external';

export function isShiprocketConfigured(): boolean {
  const email = getSetting('shiprocket_email');
  const passEnc = getSetting('shiprocket_password_enc');
  return Boolean(email && decryptSecret(passEnc));
}

export async function getShiprocketToken(forceRefresh = false): Promise<string> {
  const cachedToken = getSetting('shiprocket_token');
  const expiresAt = Number(getSetting('shiprocket_token_expires_at') || '0');

  if (!forceRefresh && cachedToken && Date.now() < expiresAt - 60_000) {
    return cachedToken;
  }

  const email = getSetting('shiprocket_email');
  const password = decryptSecret(getSetting('shiprocket_password_enc'));
  if (!email || !password) {
    throw new Error('Shiprocket API credentials are not configured in Admin Settings.');
  }

  const resp = await fetch(`${SHIPROCKET_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  const data = (await resp.json()) as { token?: string; message?: string };
  if (!resp.ok || !data.token) {
    throw new Error(data.message || `Shiprocket authentication failed (${resp.status})`);
  }

  const nextExpiry = Date.now() + 9 * 24 * 60 * 60 * 1000;
  setSetting('shiprocket_token', data.token);
  setSetting('shiprocket_token_expires_at', String(nextExpiry));
  return data.token;
}

async function shiprocketFetch<T>(
  path: string,
  options: RequestInit = {},
  retryOnAuth = true
): Promise<T> {
  const token = await getShiprocketToken(false);
  const resp = await fetch(`${SHIPROCKET_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });

  if (resp.status === 401 && retryOnAuth) {
    const freshToken = await getShiprocketToken(true);
    const retryResp = await fetch(`${SHIPROCKET_BASE}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${freshToken}`,
        ...(options.headers || {}),
      },
    });
    const retryData = (await retryResp.json()) as T & { message?: string };
    if (!retryResp.ok) {
      throw new Error(
        (retryData as { message?: string }).message || `Shiprocket error ${retryResp.status}`
      );
    }
    return retryData;
  }

  const data = (await resp.json()) as T & { message?: string; errors?: unknown };
  if (!resp.ok) {
    const errDetail = data.errors ? ` (${JSON.stringify(data.errors)})` : '';
    throw new Error((data.message || `Shiprocket API error ${resp.status}`) + errDetail);
  }
  return data;
}

export async function fetchPickupLocations() {
  return shiprocketFetch<{ data?: { shipping_address?: Array<Record<string, unknown>> } }>(
    '/settings/company/pickup',
    { method: 'GET' }
  );
}

export async function checkCourierServiceability(params: {
  delivery_postcode: string;
  weight: number;
  declared_value: number;
  length?: number;
  breadth?: number;
  height?: number;
}): Promise<{
  configured: boolean;
  couriers: CourierOption[];
  recommended_courier?: CourierOption;
  message?: string;
}> {
  if (!isShiprocketConfigured()) {
    return {
      configured: false,
      couriers: [],
      message: 'Shiprocket credentials are not yet configured in Admin Settings.',
    };
  }

  const settings = getAllSettingsMap();
  const pickupPostcode = settings.pickup_pincode || '400013';
  const query = new URLSearchParams({
    pickup_postcode: pickupPostcode,
    delivery_postcode: params.delivery_postcode,
    weight: String(Math.max(0.1, params.weight)),
    cod: '0',
    declared_value: String(Math.round(params.declared_value)),
    length: String(params.length || Number(settings.default_length_cm || 30)),
    breadth: String(params.breadth || Number(settings.default_breadth_cm || 24)),
    height: String(params.height || Number(settings.default_height_cm || 4)),
  });

  const data = await shiprocketFetch<{
    status?: number;
    data?: {
      available_courier_companies?: Array<{
        courier_company_id: number;
        courier_name: string;
        rate: number;
        etd: string;
        estimated_delivery_days: string;
        cod: number;
        rating: number;
      }>;
      recommended_courier_company_id?: number;
    };
  }>(`/courier/serviceability/?${query.toString()}`, { method: 'GET' });

  const list = data.data?.available_courier_companies || [];
  const couriers: CourierOption[] = list
    .map((c) => ({
      courier_company_id: c.courier_company_id,
      courier_name: c.courier_name,
      rate: Number(c.rate),
      etd: c.etd || '',
      estimated_delivery_days: String(c.estimated_delivery_days || ''),
      cod: 0,
      rating: Number(c.rating || 0),
    }))
    .sort((a, b) => a.rate - b.rate);

  const recommended =
    couriers.find((c) => c.courier_company_id === data.data?.recommended_courier_company_id) ||
    couriers[0];

  return {
    configured: true,
    couriers,
    recommended_courier: recommended,
  };
}

export async function createShiprocketOrder(order: Order) {
  if (order.payment_status !== 'paid') {
    throw new Error(
      'Cannot create Shiprocket shipment: only successfully paid Prepaid orders are eligible.'
    );
  }

  const settings = getAllSettingsMap();
  const totalWeight = order.items.reduce(
    (sum, item) => sum + (item.weight_kg || 0.35) * item.quantity,
    0
  );

  const nameParts = order.customer_name.trim().split(/\s+/);
  const firstName = nameParts[0] || order.customer_name;
  const lastName = nameParts.slice(1).join(' ') || '.';

  const payload: Record<string, unknown> = {
    order_id: order.order_number,
    order_date: order.created_at.slice(0, 16).replace('T', ' '),
    pickup_location: settings.shiprocket_pickup_location || 'Primary',
    billing_customer_name: firstName,
    billing_last_name: lastName,
    billing_address: order.shipping_address,
    billing_city: order.city,
    billing_pincode: order.pincode,
    billing_state: order.state,
    billing_country: 'India',
    billing_email: order.customer_email,
    billing_phone: order.customer_phone.replace(/\D/g, '').slice(-10),
    shipping_is_billing: true,
    order_items: order.items.map((item) => ({
      name: `${item.name} (${item.size} / ${item.color})`,
      sku: item.sku,
      units: item.quantity,
      selling_price: item.unit_price,
      discount: 0,
      tax: 0,
    })),
    payment_method: 'Prepaid',
    shipping_charges: order.shipping_charge,
    total_discount: order.discount_amount,
    sub_total: order.subtotal - order.discount_amount,
    length: Number(settings.default_length_cm || 30),
    breadth: Number(settings.default_breadth_cm || 24),
    height: Number(settings.default_height_cm || 4),
    weight: Number(Math.max(0.1, totalWeight).toFixed(2)),
  };

  if (settings.shiprocket_channel_id) {
    payload.channel_id = settings.shiprocket_channel_id;
  }

  const res = await shiprocketFetch<{
    order_id?: number;
    shipment_id?: number;
    status?: string;
    status_code?: number;
    awb_code?: string;
    courier_name?: string;
  }>('/orders/create/adhoc', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  if (!res.order_id || !res.shipment_id) {
    throw new Error('Shiprocket did not return order_id and shipment_id.');
  }

  db.prepare(
    `UPDATE orders SET
      shiprocket_order_id = ?,
      shiprocket_shipment_id = ?,
      shiprocket_awb = COALESCE(?, shiprocket_awb),
      shiprocket_courier_name = COALESCE(?, shiprocket_courier_name),
      order_status = CASE WHEN order_status = 'confirmed' THEN 'processing' ELSE order_status END,
      updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    String(res.order_id),
    String(res.shipment_id),
    res.awb_code || null,
    res.courier_name || null,
    order.id
  );

  return res;
}

export async function assignShiprocketAwb(orderId: number, shipmentId: string, courierId?: number) {
  const body: Record<string, unknown> = { shipment_id: Number(shipmentId) };
  if (courierId) body.courier_id = Number(courierId);

  const res = await shiprocketFetch<{
    awb_assign_status?: number;
    response?: {
      data?: {
        awb_code?: string;
        courier_company_id?: number;
        courier_name?: string;
      };
    };
  }>('/courier/assign/awb', {
    method: 'POST',
    body: JSON.stringify(body),
  });

  const awbData = res.response?.data;
  if (!awbData?.awb_code) {
    throw new Error('Shiprocket failed to assign an AWB number for this shipment.');
  }

  db.prepare(
    `UPDATE orders SET
      shiprocket_awb = ?,
      shiprocket_courier_id = ?,
      shiprocket_courier_name = ?,
      order_status = 'shipped',
      updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    awbData.awb_code,
    awbData.courier_company_id || courierId || null,
    awbData.courier_name || null,
    orderId
  );

  return awbData;
}

export async function scheduleShiprocketPickup(orderId: number, shipmentId: string) {
  const res = await shiprocketFetch<{
    pickup_status?: number;
    response?: { pickup_scheduled_date?: string; data?: string };
  }>('/courier/generate/pickup', {
    method: 'POST',
    body: JSON.stringify({ shipment_id: [Number(shipmentId)] }),
  });

  const scheduledAt = res.response?.pickup_scheduled_date || new Date().toISOString();
  db.prepare(
    `UPDATE orders SET shiprocket_pickup_scheduled_at = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(scheduledAt, orderId);

  return res;
}

export async function generateShiprocketLabel(orderId: number, shipmentId: string) {
  const res = await shiprocketFetch<{ label_created?: number; label_url?: string }>(
    '/courier/generate/label',
    {
      method: 'POST',
      body: JSON.stringify({ shipment_id: [Number(shipmentId)] }),
    }
  );

  if (!res.label_url) {
    throw new Error('Shiprocket did not return a shipping label URL.');
  }

  db.prepare(
    `UPDATE orders SET shiprocket_label_url = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(res.label_url, orderId);

  return res.label_url;
}

export async function generateShiprocketInvoice(orderId: number, shiprocketOrderId: string) {
  const res = await shiprocketFetch<{ is_invoice_created?: boolean; invoice_url?: string }>(
    '/orders/print/invoice',
    {
      method: 'POST',
      body: JSON.stringify({ ids: [Number(shiprocketOrderId)] }),
    }
  );

  if (!res.invoice_url) {
    throw new Error('Shiprocket did not return an invoice PDF URL.');
  }

  db.prepare(
    `UPDATE orders SET shiprocket_invoice_url = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(res.invoice_url, orderId);

  return res.invoice_url;
}

export function mapShiprocketStatusToOrderStatus(srStatus: string): OrderStatus | null {
  const s = (srStatus || '').toLowerCase();
  if (s.includes('delivered')) return 'delivered';
  if (s.includes('out for delivery') || s.includes('in transit') || s.includes('dispatched')) {
    return 'in_transit';
  }
  if (s.includes('picked up') || s.includes('shipped') || s.includes('awb')) return 'shipped';
  if (s.includes('cancel')) return 'cancelled';
  if (s.includes('rto') || s.includes('return')) return 'returned';
  return null;
}

export async function syncShiprocketTracking(order: Order) {
  if (!order.shiprocket_awb && !order.shiprocket_shipment_id) {
    throw new Error('No Shiprocket AWB or Shipment ID is attached to this order yet.');
  }

  const endpoint = order.shiprocket_awb
    ? `/courier/track/awb/${encodeURIComponent(order.shiprocket_awb)}`
    : `/courier/track/shipment/${encodeURIComponent(order.shiprocket_shipment_id!)}`;

  const res = await shiprocketFetch<{
    tracking_data?: {
      track_status?: number;
      shipment_status?: number;
      track_url?: string;
      etd?: string;
      shipment_track?: Array<{ current_status?: string; edd?: string }>;
      shipment_track_activities?: Array<{
        date: string;
        activity: string;
        location: string;
        status?: string;
      }>;
    };
  }>(endpoint, { method: 'GET' });

  const td = res.tracking_data;
  const currentStatus = td?.shipment_track?.[0]?.current_status || 'Synced';
  const trackingPayload = {
    current_status: currentStatus,
    etd: td?.etd || td?.shipment_track?.[0]?.edd || '',
    track_url: td?.track_url || '',
    scans: td?.shipment_track_activities || [],
    last_synced_at: new Date().toISOString(),
  };

  const mappedStatus = mapShiprocketStatusToOrderStatus(currentStatus);

  db.prepare(
    `UPDATE orders SET
      shiprocket_tracking_json = ?,
      order_status = COALESCE(?, order_status),
      updated_at = datetime('now')
     WHERE id = ?`
  ).run(JSON.stringify(trackingPayload), mappedStatus, order.id);

  return trackingPayload;
}

export async function cancelShiprocketOrder(shiprocketOrderId: string) {
  return shiprocketFetch('/orders/cancel', {
    method: 'POST',
    body: JSON.stringify({ ids: [Number(shiprocketOrderId)] }),
  });
}
