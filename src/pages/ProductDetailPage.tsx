import React, { useEffect, useState } from 'react';
import {
  Check,
  Heart,
  Maximize2,
  Minus,
  Plus,
  ShieldCheck,
  Star,
  Truck,
  X,
} from 'lucide-react';
import type { CourierOption, Product, Review, SizeCode } from '../types';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/ProductCard';
import { PageBackground } from '../components/PageBackground';

interface ProductDetailPageProps {
  slug: string;
  navigate: (path: string) => void;
}

export function ProductDetailPage({ slug, navigate }: ProductDetailPageProps) {
  const { addToCart, wishlistIds, toggleWishlist, notify, user } = useStore();
  const [product, setProduct] = useState<Product | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [related, setRelated] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [zoomOrigin, setZoomOrigin] = useState<{ x: number; y: number } | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const [selectedColor, setSelectedColor] = useState('');
  const [selectedSize, setSelectedSize] = useState<SizeCode | ''>('');
  const [quantity, setQuantity] = useState(1);

  // PIN code serviceability check
  const [pincode, setPincode] = useState('');
  const [pinLoading, setPinLoading] = useState(false);
  const [pinResult, setPinResult] = useState<{
    message?: string;
    serviceable?: boolean;
    couriers?: CourierOption[];
    shipping_charge?: number;
  } | null>(null);

  // Review submission
  const [revName, setRevName] = useState(user?.name || '');
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [revSubmitting, setRevSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setActiveImageIdx(0);
    fetch(`/api/products/${encodeURIComponent(slug)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('Product not found');
        return res.json();
      })
      .then((data: { product: Product; reviews: Review[]; related: Product[] }) => {
        if (!active) return;
        setProduct(data.product);
        setReviews(data.reviews || []);
        setRelated(data.related || []);

        const firstColor = data.product.colors[0]?.name || '';
        setSelectedColor(firstColor);
        const firstInStock =
          data.product.variants.find(
            (v) => v.color === firstColor && v.stock > 0
          ) || data.product.variants.find((v) => v.stock > 0);
        setSelectedSize(firstInStock ? firstInStock.size : '');
        setQuantity(1);
      })
      .catch(() => {
        if (active) setProduct(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return (
      <PageBackground>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 animate-pulse">
            <div className="lg:col-span-7 aspect-[4/3] bg-surface" />
            <div className="lg:col-span-5 space-y-4">
              <div className="h-6 w-32 bg-surface" />
              <div className="h-10 w-3/4 bg-surface" />
              <div className="h-24 w-full bg-surface" />
            </div>
          </div>
        </div>
      </PageBackground>
    );
  }

  if (!product) {
    return (
      <PageBackground>
        <div className="max-w-3xl mx-auto px-4 py-24 text-center space-y-4">
          <h1 className="font-display text-2xl font-semibold text-ink">
            Product not found
          </h1>
          <p className="text-sm text-muted">
            This piece may have been disabled or removed from the catalog.
          </p>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="px-6 py-3 bg-accent text-bg text-sm font-medium"
          >
            Return to Shop
          </button>
        </div>
      </PageBackground>
    );
  }

  const activeVariant = product.variants.find(
    (v) => v.color === selectedColor && v.size === selectedSize
  );
  const availableStock = activeVariant?.stock ?? 0;
  const effectivePrice = product.discount_price ?? product.price;
  const hasDiscount =
    product.discount_price !== null && product.discount_price < product.price;
  const isSaved = wishlistIds.includes(product.id);

  const handleColorSelect = (colorName: string) => {
    setSelectedColor(colorName);
    const matchingAvailable = product.variants.find(
      (v) => v.color === colorName && v.size === selectedSize && v.stock > 0
    );
    if (!matchingAvailable) {
      const firstAvail = product.variants.find((v) => v.color === colorName && v.stock > 0);
      setSelectedSize(firstAvail ? firstAvail.size : '');
    }
    setQuantity(1);
  };

  const handleAdd = (buyNow = false) => {
    if (!activeVariant || availableStock <= 0) {
      notify('Selected size or colour is currently out of stock.', 'error');
      return;
    }
    addToCart(
      {
        productId: product.id,
        name: product.name,
        slug: product.slug,
        image: product.images[0] || '',
        price: product.price,
        discount_price: product.discount_price,
        size: activeVariant.size,
        color: activeVariant.color,
        sku: activeVariant.sku,
        quantity: Math.min(quantity, availableStock),
        weight_kg: product.weight_kg,
      },
      !buyNow
    );
    if (buyNow) {
      navigate('/checkout');
    }
  };

  const handleCheckPincode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(pincode.trim())) {
      notify('Please enter a valid 6-digit Indian PIN code.', 'error');
      return;
    }
    setPinLoading(true);
    try {
      const res = await fetch('/api/shipping/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pincode: pincode.trim(),
          weight: product.weight_kg,
          subtotal: effectivePrice * quantity,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to check PIN');
      setPinResult(data);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Serviceability check failed', 'error');
    } finally {
      setPinLoading(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revName.trim() || !revComment.trim()) return;
    setRevSubmitting(true);
    try {
      const res = await fetch(`/api/products/${product.id}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_name: revName.trim(),
          rating: revRating,
          comment: revComment.trim(),
        }),
      });
      const data = (await res.json()) as { review?: Review; error?: string };
      if (!res.ok || !data.review) throw new Error(data.error || 'Failed to submit review');
      setReviews((prev) => [data.review!, ...prev]);
      setRevComment('');
      notify('Thank you for submitting your review.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Review error', 'error');
    } finally {
      setRevSubmitting(false);
    }
  };

  const mainImage = product.images[activeImageIdx] || product.images[0] || '';

  return (
    <>
      <PageBackground>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      {/* Breadcrumb */}
      <nav className="text-xs text-muted mb-8 flex items-center gap-2">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            navigate('/');
          }}
          className="hover:text-accent"
        >
          Home
        </a>
        <span>/</span>
        <a
          href="/shop"
          onClick={(e) => {
            e.preventDefault();
            navigate('/shop');
          }}
          className="hover:text-accent"
        >
          Shop
        </a>
        <span>/</span>
        <span className="text-ink font-medium truncate min-w-0">{product.name}</span>
      </nav>

      {/* Main Split Module */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
        {/* Left: Multi-Image Gallery with Interactive Zoom */}
        <div className="lg:col-span-7 space-y-4 lg:sticky lg:top-24">
          <div
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const x = ((e.clientX - rect.left) / rect.width) * 100;
              const y = ((e.clientY - rect.top) / rect.height) * 100;
              setZoomOrigin({ x, y });
            }}
            onMouseLeave={() => setZoomOrigin(null)}
            onClick={() => setLightboxOpen(true)}
            className="relative aspect-[4/3] w-full bg-surface border border-primary/40 overflow-hidden cursor-zoom-in"
          >
            {mainImage && (
              <img
                src={mainImage}
                alt={product.name}
                referrerPolicy="no-referrer"
                decoding="async"
                style={
                  zoomOrigin
                    ? {
                        transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                        transform: 'scale(1.85)',
                      }
                    : undefined
                }
                className="w-full h-full object-cover transition-transform duration-150 ease-out"
              />
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setLightboxOpen(true);
              }}
              aria-label="Open fullscreen zoom"
              className="absolute bottom-3 right-3 p-2 bg-surface/90 border border-primary/40 text-ink hover:bg-surface"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>

          {product.images.length > 1 && (
            <div className="grid grid-cols-4 sm:grid-cols-5 gap-3">
              {product.images.map((img, idx) => (
                <button
                  key={`${img}-${idx}`}
                  type="button"
                  onClick={() => setActiveImageIdx(idx)}
                  className={`aspect-[4/3] bg-surface overflow-hidden border transition-colors ${
                    idx === activeImageIdx
                      ? 'border-accent ring-1 ring-accent'
                      : 'border-primary/40 hover:border-accent'
                  }`}
                >
                  <img
                    src={img}
                    alt={`${product.name} view ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Contiguous Purchase Module */}
        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-2 border-b border-primary/40 pb-6">
            <div className="flex items-center gap-2 text-xs text-muted">
              <span>{product.category}</span>
              <span aria-hidden="true">·</span>
              <span>
                {product.total_stock > 0 ? 'In Stock' : 'Currently Sold Out'}
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink tracking-tight">
              {product.name}
            </h1>
            <div className="flex items-baseline gap-3 pt-1 font-mono-tabular">
              <span className="text-xl font-semibold text-ink">
                ₹{effectivePrice.toLocaleString('en-IN')}
              </span>
              {hasDiscount && (
                <>
                  <span className="text-sm text-muted line-through">
                    ₹{product.price.toLocaleString('en-IN')}
                  </span>
                  <span className="text-xs font-medium text-accent">
                    Save ₹{(product.price - effectivePrice).toLocaleString('en-IN')}
                  </span>
                </>
              )}
            </div>
            <p className="text-xs text-muted">Inclusive of all taxes</p>
          </div>

          <p className="text-sm text-muted leading-relaxed">{product.description}</p>

          {/* Colour Selector */}
          {product.colors.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold uppercase tracking-wider text-muted">
                  Colour
                </span>
                <span className="font-medium text-ink">{selectedColor}</span>
              </div>
              <div className="flex flex-wrap gap-2.5">
                {product.colors.map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => handleColorSelect(c.name)}
                    className={`flex items-center gap-2 px-3 py-2 border text-xs font-medium transition-colors ${
                      selectedColor === c.name
                        ? 'border-accent bg-surface text-ink'
                        : 'border-primary/40 bg-surface text-muted hover:border-accent'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-primary/40 shrink-0"
                      style={{ backgroundColor: c.hex }}
                    />
                    <span>{c.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Size Selector */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold uppercase tracking-wider text-muted">
                Select Size
              </span>
              {activeVariant && (
                <span
                  className={`font-mono-tabular ${
                    availableStock > 0 ? 'text-muted' : 'text-red-400 font-medium'
                  }`}
                >
                  {availableStock > 0
                    ? `${availableStock} in stock (${activeVariant.sku})`
                    : 'Out of stock'}
                </span>
              )}
            </div>
            <div className="grid grid-cols-6 gap-2">
              {product.sizes.map((size) => {
                const variant = product.variants.find(
                  (v) => v.color === selectedColor && v.size === size
                );
                const stock = variant?.stock ?? 0;
                const disabled = stock <= 0;
                return (
                  <button
                    key={size}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      setSelectedSize(size);
                      setQuantity(1);
                    }}
                    className={`py-2.5 text-xs font-medium border transition-colors ${
                      disabled
                        ? 'border-primary/40 bg-surface text-muted line-through cursor-not-allowed'
                        : selectedSize === size
                        ? 'border-accent bg-accent text-bg'
                        : 'border-primary/40 bg-surface text-ink hover:border-accent'
                    }`}
                  >
                    {size}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quantity & Actions */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-3">
              <div className="inline-flex items-center border border-primary/40 bg-surface">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="p-3 text-muted hover:text-accent"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="px-4 text-sm font-mono-tabular font-medium">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setQuantity((q) => Math.min(Math.max(1, availableStock), q + 1))
                  }
                  disabled={availableStock <= 0 || quantity >= availableStock}
                  aria-label="Increase quantity"
                  className="p-3 text-muted hover:text-accent disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={availableStock <= 0}
                onClick={() => handleAdd(false)}
                className="flex-1 py-3.5 bg-accent text-bg text-sm font-semibold hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59] transition-colors disabled:bg-primary/30 disabled:text-muted disabled:cursor-not-allowed"
              >
                {availableStock > 0 ? 'Add to Cart' : 'Unavailable'}
              </button>

              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                aria-label="Save to wishlist"
                className="p-3.5 border border-primary/40 bg-surface text-ink hover:border-accent"
              >
                <Heart className={`w-4 h-4 ${isSaved ? 'fill-accent' : ''}`} />
              </button>
            </div>

            <button
              type="button"
              disabled={availableStock <= 0}
              onClick={() => handleAdd(true)}
              className="w-full py-3.5 border border-accent bg-surface text-ink text-sm font-semibold hover:bg-surface transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Buy Now
            </button>
          </div>

          {/* Delivery PIN Check via Shiprocket */}
          <div className="border-t border-primary/40 pt-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
              <Truck className="w-4 h-4" />
              <span>Check Delivery & Courier Estimate</span>
            </div>
            <form onSubmit={handleCheckPincode} className="flex gap-2">
              <input
                type="text"
                maxLength={6}
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter 6-digit PIN (e.g. 400001)"
                className="flex-1 px-3 py-2 bg-surface border border-primary/40 text-sm font-mono-tabular focus:outline-none focus:border-accent"
              />
              <button
                type="submit"
                disabled={pinLoading}
                className="px-4 py-2 bg-accent text-bg text-xs font-medium hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59] whitespace-nowrap shrink-0"
              >
                {pinLoading ? 'Checking...' : 'Check PIN'}
              </button>
            </form>

            {pinResult && (
              <div className="p-3.5 bg-surface border border-primary/40 text-xs space-y-1.5">
                {pinResult.couriers && pinResult.couriers.length > 0 ? (
                  <>
                    <div className="flex items-center gap-1.5 font-medium text-accent">
                      <Check className="w-3.5 h-3.5" />
                      <span>
                        Serviceable via {pinResult.couriers[0].courier_name} · Est. delivery{' '}
                        {pinResult.couriers[0].etd || `${pinResult.couriers[0].estimated_delivery_days} days`}
                      </span>
                    </div>
                    <p className="text-muted font-mono-tabular">
                      Shipping:{' '}
                      {pinResult.shipping_charge === 0
                        ? 'FREE'
                        : `₹${pinResult.shipping_charge}`}
                    </p>
                  </>
                ) : (
                  <p className="text-muted">
                    {pinResult.message ||
                      `Standard shipping ₹${pinResult.shipping_charge ?? 99} · Free above threshold`}
                  </p>
                )}
              </div>
            )}

            <div className="flex items-center gap-2 text-xs text-muted pt-1">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>7-day easy returns · Prepaid via UPI, Google Pay, PhonePe, Paytm, Cards & Net Banking</span>
            </div>
          </div>
        </div>
      </div>

      {/* Reviews Section */}
      <section className="mt-20 pt-14 border-t border-primary/40 grid grid-cols-1 lg:grid-cols-12 gap-12">
        <div className="lg:col-span-7 space-y-6">
          <h2 className="font-display text-2xl font-semibold text-ink">
            Customer Reviews ({reviews.length})
          </h2>
          {reviews.length === 0 ? (
            <p className="text-sm text-muted">
              No reviews for this garment yet. Be the first to share your fit feedback.
            </p>
          ) : (
            <div className="divide-y divide-primary/20 border-t border-primary/40">
              {reviews.map((r) => (
                <div key={r.id} className="py-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1">
                      {Array.from({ length: r.rating }).map((_, idx) => (
                        <Star key={idx} className="w-3.5 h-3.5 fill-accent text-ink" />
                      ))}
                    </div>
                    <span className="text-xs text-muted font-mono-tabular">
                      {r.created_at.slice(0, 10)}
                    </span>
                  </div>
                  <p className="text-sm text-muted leading-relaxed">{r.comment}</p>
                  <p className="text-xs font-medium text-ink">{r.customer_name}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <form
          onSubmit={handleReviewSubmit}
          className="lg:col-span-5 p-6 bg-surface border border-primary/40 space-y-4 self-start"
        >
          <h3 className="font-display text-lg font-semibold text-ink">Write a Review</h3>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Your Name</label>
            <input
              type="text"
              required
              value={revName}
              onChange={(e) => setRevName(e.target.value)}
              placeholder="e.g. Rohan K., Pune"
              className="w-full px-3 py-2 border border-primary/40 text-sm focus:outline-none focus:border-accent"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Rating</label>
            <select
              value={revRating}
              onChange={(e) => setRevRating(Number(e.target.value))}
              className="w-full px-3 py-2 border border-primary/40 text-sm bg-surface focus:outline-none focus:border-accent"
            >
              <option value={5}>5 — Exceptional</option>
              <option value={4}>4 — Very Good</option>
              <option value={3}>3 — Good</option>
              <option value={2}>2 — Fair</option>
              <option value={1}>1 — Poor</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Review</label>
            <textarea
              rows={3}
              required
              value={revComment}
              onChange={(e) => setRevComment(e.target.value)}
              placeholder="Share thoughts on fabric weight, sizing, and wash durability..."
              className="w-full px-3 py-2 border border-primary/40 text-sm focus:outline-none focus:border-accent"
            />
          </div>
          <button
            type="submit"
            disabled={revSubmitting}
            className="w-full py-2.5 bg-accent text-bg text-xs font-semibold hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59]"
          >
            {revSubmitting ? 'Submitting...' : 'Post Review'}
          </button>
        </form>
      </section>

      {/* Related Products */}
      {related.length > 0 && (
        <section className="mt-20 pt-14 border-t border-primary/40">
          <h2 className="font-display text-2xl font-semibold text-ink mb-8">
            Related Pieces
          </h2>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-8 sm:gap-x-8 sm:gap-y-12">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} navigate={navigate} />
            ))}
          </div>
        </section>
      )}

      </div>
      </PageBackground>

      {/* Lightbox Modal */}
      {lightboxOpen && mainImage && (
        <div
          data-no-reveal
          onClick={() => setLightboxOpen(false)}
          className="lightbox-safe fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-6 cursor-zoom-out"
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close zoom view"
            className="absolute top-6 right-6 p-2 bg-surface/10 text-ink hover:bg-surface/20"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={mainImage}
            alt={product.name}
            referrerPolicy="no-referrer"
            className="max-h-[90vh] max-w-[90vw] object-contain"
          />
        </div>
      )}
    </>
  );
}
