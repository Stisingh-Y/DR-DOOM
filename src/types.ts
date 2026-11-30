export type SizeCode = 'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL';

export interface ProductColor {
  name: string;
  hex: string;
}

export interface ProductVariant {
  size: SizeCode;
  color: string;
  sku: string;
  stock: number;
}

export interface Product {
  id: number;
  name: string;
  slug: string;
  description: string;
  category: string;
  price: number;
  discount_price: number | null;
  weight_kg: number;
  length_cm: number;
  breadth_cm: number;
  height_cm: number;
  sizes: SizeCode[];
  colors: ProductColor[];
  variants: ProductVariant[];
  total_stock: number;
  images: string[];
  is_new_arrival: boolean;
  is_best_seller: boolean;
  is_enabled: boolean;
  popularity: number;
  created_at: string;
  updated_at: string;
}

export interface Review {
  id: number;
  product_id: number;
  customer_name: string;
  rating: number;
  comment: string;
  verified_purchase: boolean;
  created_at: string;
}

export interface User {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: 'customer' | 'admin';
  created_at: string;
}

export interface CartItem {
  productId: number;
  name: string;
  slug: string;
  image: string;
  price: number;
  discount_price: number | null;
  size: SizeCode;
  color: string;
  sku: string;
  quantity: number;
  weight_kg: number;
}

export type PaymentMethod = 'upi' | 'card' | 'netbanking' | 'wallet';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';
export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'shipped'
  | 'in_transit'
  | 'delivered'
  | 'cancelled'
  | 'return_requested'
  | 'returned';

export interface OrderItem {
  product_id: number;
  name: string;
  sku: string;
  size: SizeCode;
  color: string;
  quantity: number;
  unit_price: number;
  image: string;
  weight_kg: number;
}

export interface TrackingScan {
  date: string;
  activity: string;
  location: string;
  status?: string;
}

export interface Order {
  id: number;
  order_number: string;
  user_id: number | null;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  shipping_address: string;
  city: string;
  state: string;
  pincode: string;
  items: OrderItem[];
  subtotal: number;
  discount_amount: number;
  coupon_code: string | null;
  shipping_charge: number;
  total_amount: number;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  order_status: OrderStatus;
  shiprocket_order_id: string | null;
  shiprocket_shipment_id: string | null;
  shiprocket_awb: string | null;
  shiprocket_courier_id: number | null;
  shiprocket_courier_name: string | null;
  shiprocket_label_url: string | null;
  shiprocket_invoice_url: string | null;
  shiprocket_pickup_scheduled_at: string | null;
  shiprocket_tracking: {
    current_status?: string;
    etd?: string;
    track_url?: string;
    scans?: TrackingScan[];
    last_synced_at?: string;
  } | null;
  created_at: string;
  updated_at: string;
}

export interface Coupon {
  id: number;
  code: string;
  discount_type: 'percent' | 'flat';
  discount_value: number;
  min_order_amount: number;
  max_discount: number | null;
  usage_limit: number | null;
  used_count: number;
  expires_at: string | null;
  is_active: boolean;
  created_at: string;
}

export interface ReturnRequest {
  id: number;
  order_id: number;
  order_number: string;
  customer_email: string;
  reason: string;
  details: string;
  status: 'requested' | 'approved' | 'rejected' | 'pickup_scheduled' | 'refunded';
  admin_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface PublicStoreSettings {
  brand_name: string;
  brand_tagline: string;
  support_email: string;
  support_phone: string;
  store_address: string;
  hero_title: string;
  hero_subtitle: string;
  hero_cta: string;
  hero_image: string;
  promo_image: string;
  promo_banner_text: string;
  free_shipping_threshold: number;
  flat_shipping_rate: number;
  razorpay_enabled: boolean;
  razorpay_configured: boolean;
  razorpay_key_id: string;
  upi_enabled: boolean;
  card_enabled: boolean;
  netbanking_enabled: boolean;
  wallet_enabled: boolean;
  shiprocket_configured: boolean;
}

export interface AdminStoreSettings extends PublicStoreSettings {
  pickup_pincode: string;
  shiprocket_email: string;
  shiprocket_has_password: boolean;
  shiprocket_pickup_location: string;
  shiprocket_channel_id: string;
  auto_shiprocket_on_confirm: boolean;
  default_weight_kg: number;
  default_length_cm: number;
  default_breadth_cm: number;
  default_height_cm: number;
  razorpay_has_secret: boolean;
  smtp_host: string;
  smtp_port: number;
  smtp_user: string;
  smtp_has_pass: boolean;
  smtp_from: string;
}

export interface CourierOption {
  courier_company_id: number;
  courier_name: string;
  rate: number;
  etd: string;
  estimated_delivery_days: string;
  cod: number;
  rating: number;
}
