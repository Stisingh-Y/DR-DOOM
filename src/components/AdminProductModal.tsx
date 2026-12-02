import React, { useState } from 'react';
import { Plus, Trash2, Upload, X } from 'lucide-react';
import type { Product, ProductColor, ProductVariant, SizeCode } from '../types';
import { useStore } from '../context/StoreContext';

interface AdminProductModalProps {
  product: Product | null;
  token: string;
  onClose: () => void;
  onSaved: () => void;
}

const ALL_SIZES: SizeCode[] = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

export function AdminProductModal({
  product,
  token,
  onClose,
  onSaved,
}: AdminProductModalProps) {
  const { notify } = useStore();
  const [name, setName] = useState(product?.name || '');
  const [category, setCategory] = useState(product?.category || 'Boxy Fit');
  const [description, setDescription] = useState(product?.description || '');
  const [price, setPrice] = useState(product ? String(product.price) : '');
  const [discountPrice, setDiscountPrice] = useState(
    product?.discount_price ? String(product.discount_price) : ''
  );
  const [weightKg, setWeightKg] = useState(String(product?.weight_kg ?? 0.35));
  const [lengthCm, setLengthCm] = useState(String(product?.length_cm ?? 30));
  const [breadthCm, setBreadthCm] = useState(String(product?.breadth_cm ?? 24));
  const [heightCm, setHeightCm] = useState(String(product?.height_cm ?? 4));

  const [sizes, setSizes] = useState<SizeCode[]>(
    product?.sizes || ['S', 'M', 'L', 'XL']
  );
  const [colors, setColors] = useState<ProductColor[]>(
    product?.colors || [{ name: 'Obsidian Black', hex: '#141416' }]
  );
  const [variants, setVariants] = useState<ProductVariant[]>(() => {
    if (product?.variants && product.variants.length > 0) return product.variants;
    return ['S', 'M', 'L', 'XL'].map((s) => ({
      size: s as SizeCode,
      color: 'Obsidian Black',
      sku: `KA-TEE-OBS-${s}`,
      stock: 10,
    }));
  });

  const [images, setImages] = useState<string[]>(product?.images || []);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [newColorName, setNewColorName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#27272A');

  const [isNewArrival, setIsNewArrival] = useState(product?.is_new_arrival ?? true);
  const [isBestSeller, setIsBestSeller] = useState(product?.is_best_seller ?? false);
  const [isEnabled, setIsEnabled] = useState(product?.is_enabled ?? true);

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const syncVariants = (nextSizes: SizeCode[], nextColors: ProductColor[]) => {
    setVariants((prev) => {
      const updated: ProductVariant[] = [];
      const prefix = (name || 'TEE')
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(0, 4)
        .toUpperCase() || 'TEE';
      for (const c of nextColors) {
        for (const s of nextSizes) {
          const existing = prev.find(
            (v) => v.size === s && v.color.toLowerCase() === c.name.toLowerCase()
          );
          if (existing) {
            updated.push(existing);
          } else {
            updated.push({
              size: s,
              color: c.name,
              sku: `KA-${prefix}-${c.name.slice(0, 3).toUpperCase()}-${s}`,
              stock: 10,
            });
          }
        }
      }
      return updated;
    });
  };

  const toggleSize = (size: SizeCode) => {
    const next = sizes.includes(size)
      ? sizes.filter((s) => s !== size)
      : [...sizes, size].sort((a, b) => ALL_SIZES.indexOf(a) - ALL_SIZES.indexOf(b));
    setSizes(next);
    syncVariants(next, colors);
  };

  const handleAddColor = () => {
    if (!newColorName.trim()) return;
    if (colors.some((c) => c.name.toLowerCase() === newColorName.trim().toLowerCase())) {
      notify('This colour already exists on the product.', 'info');
      return;
    }
    const next = [...colors, { name: newColorName.trim(), hex: newColorHex }];
    setColors(next);
    syncVariants(sizes, next);
    setNewColorName('');
  };

  const handleRemoveColor = (colorName: string) => {
    if (colors.length <= 1) {
      notify('At least one colour is required.', 'info');
      return;
    }
    const next = colors.filter((c) => c.name !== colorName);
    setColors(next);
    syncVariants(sizes, next);
  };

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const formData = new FormData();
      Array.from(files).forEach((file) => formData.append('images', file));
      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      setImages((prev) => [...prev, ...(data.urls || [])]);
      notify('Images uploaded.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload error', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleAddImageUrl = () => {
    if (!imageUrlInput.trim()) return;
    setImages((prev) => [...prev, imageUrlInput.trim()]);
    setImageUrlInput('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !price || Number(price) <= 0) {
      notify('Product name and positive price are required.', 'error');
      return;
    }
    if (sizes.length === 0 || colors.length === 0) {
      notify('Select at least one size and one colour.', 'error');
      return;
    }

    setSaving(true);
    try {
      const url = product ? `/api/admin/products/${product.id}` : '/api/admin/products';
      const method = product ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: name.trim(),
          category: category.trim(),
          description: description.trim(),
          price: Number(price),
          discount_price: discountPrice ? Number(discountPrice) : null,
          weight_kg: Number(weightKg || 0.35),
          length_cm: Number(lengthCm || 30),
          breadth_cm: Number(breadthCm || 24),
          height_cm: Number(heightCm || 4),
          sizes,
          colors,
          variants,
          images,
          is_new_arrival: isNewArrival,
          is_best_seller: isBestSeller,
          is_enabled: isEnabled,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save product');
      notify(product ? 'Product updated.' : 'New T-shirt created.', 'success');
      onSaved();
      onClose();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Save error', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-no-reveal
      className="modal-safe fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
    >
      <div className="bg-surface border border-primary/40 w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl">
        <div className="px-6 py-4 border-b border-primary/40 flex items-center justify-between shrink-0">
          <h2 className="font-display text-lg font-semibold text-ink">
            {product ? `Edit: ${product.name}` : 'Add New T-Shirt'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 text-muted hover:text-accent"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-6">
          {/* Basic Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-muted mb-1">
                Product Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Heavyweight Boxy Tee — Charcoal"
                className="w-full px-3 py-2 border border-primary/40 text-sm focus:outline-none focus:border-accent"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-muted mb-1">
                Category *
              </label>
              <input
                type="text"
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Boxy Fit, Oversized, Graphic, Heavyweight Crew"
                className="w-full px-3 py-2 border border-primary/40 text-sm focus:outline-none focus:border-accent"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  Price (₹) *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full px-3 py-2 border border-primary/40 text-sm font-mono-tabular focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  Discount Price (₹)
                </label>
                <input
                  type="number"
                  min={1}
                  value={discountPrice}
                  onChange={(e) => setDiscountPrice(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 border border-primary/40 text-sm font-mono-tabular focus:outline-none focus:border-accent"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-muted mb-1">
                Description
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Fabric GSM, fit notes, wash care, stitching details..."
                className="w-full px-3 py-2 border border-primary/40 text-sm focus:outline-none focus:border-accent"
              />
            </div>
          </div>

          {/* Multi-Image Upload */}
          <div className="space-y-3 border-t border-primary/40 pt-5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-muted">
                Product Images ({images.length})
              </label>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-accent text-bg text-xs font-medium cursor-pointer hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59]">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? 'Uploading...' : 'Upload Images'}</span>
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  onChange={handleUploadFiles}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={imageUrlInput}
                onChange={(e) => setImageUrlInput(e.target.value)}
                placeholder="Or paste image path / URL"
                className="flex-1 px-3 py-2 border border-primary/40 text-xs focus:outline-none focus:border-accent"
              />
              <button
                type="button"
                onClick={handleAddImageUrl}
                className="px-4 py-2 border border-primary/40 text-xs font-medium hover:border-accent"
              >
                Add URL
              </button>
            </div>

            {images.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
                {images.map((url, idx) => (
                  <div key={`${url}-${idx}`} className="relative aspect-square border border-primary/40 bg-surface">
                    <img
                      src={url}
                      alt={`Product ${idx + 1}`}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove image"
                      className="absolute top-1 right-1 p-1 bg-black/75 text-ink hover:bg-red-500"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Sizes & Colours */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-primary/40 pt-5">
            <div className="space-y-2.5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                Available Sizes
              </label>
              <div className="grid grid-cols-6 gap-2">
                {ALL_SIZES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => toggleSize(s)}
                    className={`py-2 text-xs font-medium border ${
                      sizes.includes(s)
                        ? 'bg-accent text-bg border-accent'
                        : 'bg-surface text-muted border-primary/40'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
                Colours
              </label>
              <div className="flex gap-2">
                <input
                  type="color"
                  value={newColorHex}
                  onChange={(e) => setNewColorHex(e.target.value)}
                  className="w-10 h-9 border border-primary/40 cursor-pointer p-0.5"
                />
                <input
                  type="text"
                  value={newColorName}
                  onChange={(e) => setNewColorName(e.target.value)}
                  placeholder="Colour name (e.g. Forest Green)"
                  className="flex-1 px-3 py-2 border border-primary/40 text-xs focus:outline-none focus:border-accent"
                />
                <button
                  type="button"
                  onClick={handleAddColor}
                  className="px-3 py-2 bg-accent text-bg text-xs font-medium flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {colors.map((c) => (
                  <div
                    key={c.name}
                    className="inline-flex items-center gap-2 px-2.5 py-1 border border-primary/40 bg-surface text-xs"
                  >
                    <span
                      className="w-3 h-3 rounded-full border border-primary/40"
                      style={{ backgroundColor: c.hex }}
                    />
                    <span>{c.name}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveColor(c.name)}
                      className="text-muted hover:text-red-400"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Variant Stock & SKU Table */}
          <div className="space-y-3 border-t border-primary/40 pt-5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
              Variant Inventory & SKUs ({variants.reduce((s, v) => s + Number(v.stock || 0), 0)}{' '}
              total units)
            </label>
            <div className="max-h-56 overflow-y-auto border border-primary/40">
              <table className="w-full text-xs text-left">
                <thead className="bg-surface border-b border-primary/40 text-muted">
                  <tr>
                    <th className="px-3 py-2">Colour</th>
                    <th className="px-3 py-2">Size</th>
                    <th className="px-3 py-2">SKU</th>
                    <th className="px-3 py-2 w-28">Stock Qty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-primary/20">
                  {variants.map((v, idx) => (
                    <tr key={`${v.color}-${v.size}`}>
                      <td className="px-3 py-2 font-medium">{v.color}</td>
                      <td className="px-3 py-2 font-mono-tabular">{v.size}</td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={v.sku}
                          onChange={(e) => {
                            const val = e.target.value;
                            setVariants((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, sku: val } : row))
                            );
                          }}
                          className="w-full px-2 py-1 border border-primary/40 font-mono-tabular"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min={0}
                          value={v.stock}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value || 0));
                            setVariants((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, stock: val } : row))
                            );
                          }}
                          className="w-full px-2 py-1 border border-primary/40 font-mono-tabular"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Shiprocket Package Specs & Flags */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-primary/40 pt-5">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">
                Weight (kg)
              </label>
              <input
                type="number"
                step="0.05"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-primary/40 text-xs font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">
                Length (cm)
              </label>
              <input
                type="number"
                value={lengthCm}
                onChange={(e) => setLengthCm(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-primary/40 text-xs font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">
                Breadth (cm)
              </label>
              <input
                type="number"
                value={breadthCm}
                onChange={(e) => setBreadthCm(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-primary/40 text-xs font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">
                Height (cm)
              </label>
              <input
                type="number"
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-primary/40 text-xs font-mono-tabular"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-2">
            <label className="flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={isEnabled}
                onChange={(e) => setIsEnabled(e.target.checked)}
                className="accent-accent"
              />
              <span>Enabled (Visible in Storefront)</span>
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={isNewArrival}
                onChange={(e) => setIsNewArrival(e.target.checked)}
                className="accent-accent"
              />
              <span>Mark as New Arrival</span>
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={isBestSeller}
                onChange={(e) => setIsBestSeller(e.target.checked)}
                className="accent-accent"
              />
              <span>Mark as Best Seller</span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-primary/40 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 border border-primary/40 text-xs font-medium text-muted hover:border-accent"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 bg-accent text-bg text-xs font-semibold hover:bg-accent/90 hover:shadow-[0_0_22px_#39E58C59] disabled:opacity-60"
            >
              {saving ? 'Saving...' : product ? 'Save Changes' : 'Create Product'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
