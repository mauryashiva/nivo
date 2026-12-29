import { ApiError, friendlyError } from '@nivo/api-client';
import { filePrefix, type Variant } from '@nivo/types';
import { Button, Dialog, Photo } from '@nivo/ui';
import { useState } from 'react';
import { inventoryApi } from '@/api/inventory.api';
import type { Selection } from '@/types/inventory';

export function Editor({
  selected,
  close,
  refresh,
}: {
  selected: Selection;
  close: () => void;
  refresh: (saved?: Variant) => void;
}) {
  const { product, variant } = selected;
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function save(data: FormData) {
    const price = Math.round(Number(data.get('price')) * 100);
    const mrp = Math.round(Number(data.get('mrp')) * 100);
    const stock = Number(data.get('stock'));
    if (price > mrp) {
      setError('Selling price exceeds MRP.');
      return;
    }
    const image = data.get('image');
    let fileId: string | undefined;
    setBusy(true);
    try {
      if (image instanceof File && image.size) fileId = (await inventoryApi.upload(image)).id;
      const previous = {
        stock: variant.stock,
        price: variant.price,
        mrp: variant.mrp,
        image: variant.image,
      };
      await inventoryApi.adjust(variant.id, { price, mrp, stock, fileId, previous });
      refresh({ ...variant, price, mrp, stock, image: fileId ? filePrefix + fileId : variant.image });
      close();
    } catch (error) {
      if (fileId) await inventoryApi.discard(fileId).catch(() => undefined);
      if (error instanceof ApiError && error.status === 409) refresh();
      setError(friendlyError(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      title="Edit variant"
      onClose={() => {
        if (!busy) close();
      }}
    >
      <div className="flex items-center gap-4 mb-6">
        <div className="art size-20 p-2">
          <Photo size="card" src={variant.image} />
        </div>
        <div>
          <h3>{product.name}</h3>
          <p className="muted">{variant.sku}</p>
          <p>{Object.values(variant.options).join(' · ')}</p>
        </div>
      </div>
      <form
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          void save(new FormData(e.currentTarget));
        }}
      >
        <div className="grid gap-3 grid-cols-2">
          {(['price', 'mrp'] as const).map((field) => (
            <label key={field}>
              {field === 'price' ? 'Price (₹)' : 'MRP (₹)'}
              <input
                name={field}
                type="number"
                min="0.01"
                step="0.01"
                max="20000000"
                defaultValue={variant[field] / 100}
                required
              />
            </label>
          ))}
        </div>
        <label>
          Units in stock
          <input
            name="stock"
            type="number"
            min="0"
            max="1000000"
            defaultValue={variant.stock}
            required
          />
        </label>
        <label>
          Replace product image
          <input name="image" type="file" accept="image/png,image/jpeg,image/webp" />
        </label>
        {error && <p role="alert">{error}</p>}
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save changes'}
        </Button>
      </form>
    </Dialog>
  );
}
