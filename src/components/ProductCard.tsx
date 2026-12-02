import React, { useState } from 'react';
import { Heart, Plus, Shirt } from 'lucide-react';
import type { Product } from '../types';
import { useStore } from '../context/StoreContext';

interface ProductCardProps {
  product: Product;
  navigate: (path: string) => void;
}

export function ProductCard({ product, navigate }: ProductCardProps) {
  const { addToCart, wishlistIds, toggleWishlist } = useStore();
  const [hovered, setHovered] = useState(false);
  const [imgError, setImgError] = useState(false);

  const primaryImg = product.images[0] || '';
  const secondaryImg = product.images[1] || primaryImg;
  const activeImg = hovered && secondaryImg ? secondaryImg : primaryImg;

  const isSaved = wishlistIds.includes(product.id);
  const effectivePrice = product.discount_price ?? product.price;
  const hasDiscount =
    product.discount_price !== null && product.discount_price < product.price;
  const discountPct = hasDiscount
    ? Math.round(((product.price - effectivePrice) / product.price) * 100)
    : 0;

  const firstAvailableVariant = product.variants.find((v) => v.stock > 0);
  const isOutOfStock = product.total_stock <= 0 || !firstAvailableVariant;

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!firstAvailableVariant) return;
    addToCart({
      productId: product.id,
      name: product.name,
      slug: product.slug,
      image: primaryImg,
      price: product.price,
      discount_price: product.discount_price,
      size: firstAvailableVariant.size,
      color: firstAvailableVariant.color,
      sku: firstAvailableVariant.sku,
      quantity: 1,
      weight_kg: product.weight_kg,
    });
  };

  return (
    <article
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={() => navigate(`/product/${product.slug}`)}
      data-hover-lift
      className="group cursor-pointer flex flex-col"
    >
      <div className="relative aspect-[4/3] w-full bg-surface overflow-hidden border border-primary/40 transition-transform duration-200 group-hover:-translate-y-0.5">
        {!imgError && activeImg ? (
          <img
            src={activeImg}
            alt={product.name}
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-surface to-primary/20 text-muted p-6 text-center">
            <Shirt className="w-10 h-10 mb-2 stroke-[1.25]" />
            <span className="text-xs font-medium text-muted">{product.name}</span>
          </div>
        )}

        {/* Wishlist Icon */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleWishlist(product.id);
          }}
          aria-label={isSaved ? 'Remove from wishlist' : 'Save to wishlist'}
          className="absolute top-3 right-3 w-8 h-8 bg-surface/90 backdrop-blur-sm border border-primary/40 flex items-center justify-center text-muted hover:text-accent transition-colors"
        >
          <Heart className={`w-4 h-4 ${isSaved ? 'fill-accent text-ink' : ''}`} />
        </button>

        {/* Subtle Single Text Tag (no pill spam) */}
        {isOutOfStock ? (
          <span className="absolute top-3 left-3 bg-surface text-ink border border-primary/60 text-[11px] font-medium px-2.5 py-1">
            Sold Out
          </span>
        ) : hasDiscount ? (
          <span className="absolute top-3 left-3 bg-surface/95 text-ink border border-primary/40 text-[11px] font-medium px-2.5 py-1 font-mono-tabular">
            -{discountPct}%
          </span>
        ) : null}

        {/* Quick Add on Hover */}
        {!isOutOfStock && (
          <button
            type="button"
            onClick={handleQuickAdd}
            className="absolute bottom-3 right-3 opacity-0 group-hover:opacity-100 translate-y-1 group-hover:translate-y-0 transition-all duration-200 bg-accent text-bg text-xs font-medium px-3 py-2 flex items-center gap-1.5 hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Quick Add ({firstAvailableVariant.size})</span>
          </button>
        )}
      </div>

      {/* Clean Unboxed Metadata */}
      <div className="pt-3.5 flex flex-col gap-1">
        <div className="flex items-center gap-2 text-xs text-muted">
          <span>{product.category}</span>
          {product.is_new_arrival && (
            <>
              <span aria-hidden="true">·</span>
              <span>New Arrival</span>
            </>
          )}
          {product.is_best_seller && !product.is_new_arrival && (
            <>
              <span aria-hidden="true">·</span>
              <span>Best Seller</span>
            </>
          )}
        </div>

        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
          <h3 className="text-[15px] font-semibold text-ink leading-snug group-hover:underline decoration-primary underline-offset-4 min-w-0">
            {product.name}
          </h3>
          <div className="flex items-baseline gap-2 shrink-0 font-mono-tabular text-sm">
            <span className="font-semibold text-ink">
              ₹{effectivePrice.toLocaleString('en-IN')}
            </span>
            {hasDiscount && (
              <span className="text-xs text-muted line-through">
                ₹{product.price.toLocaleString('en-IN')}
              </span>
            )}
          </div>
        </div>

        {/* Swatch Dots */}
        {product.colors.length > 0 && (
          <div className="flex items-center gap-1.5 pt-1">
            {product.colors.map((c) => (
              <span
                key={c.name}
                title={c.name}
                className="w-3 h-3 rounded-full border border-primary/40"
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>
        )}
      </div>
    </article>
  );
}
