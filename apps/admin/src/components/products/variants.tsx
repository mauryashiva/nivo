import type { Dimension, EditableVariant, ProductSetup } from '@nivo/types';
import { variantScope } from '@nivo/types';
import { Button, Dialog } from '@nivo/ui';
import { Images, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { AttributeDialog } from '@/components/products/attributes';
import { describe, generate } from '@/lib/products';
import type { EditorProps } from '@/types/products';

type Numbers = Pick<EditableVariant, 'price' | 'mrp' | 'stock'>;
function Numeric({
  label,
  value,
  onChange,
  stock = false,
}: {
  label: string;
  value?: number;
  onChange: (value: number | undefined) => void;
  stock?: boolean;
}) {
  const factor = stock ? 1 : 100;
  return (
    <label>
      {label}
      <input
        type="number"
        step={stock ? 1 : 0.01}
        min={0}
        inputMode={stock ? 'numeric' : 'decimal'}
        defaultValue={value === undefined ? '' : value / factor}
        onChange={(e) =>
          onChange(e.target.value === '' ? undefined : Math.round(Number(e.target.value) * factor))
        }
      />
    </label>
  );
}
export function Variants({
  product,
  update,
  setup,
  images,
}: EditorProps & { setup: ProductSetup; images: (scope: string) => void }) {
  const [editing, edit] = useState<number>();
  const [bulk, setBulk] = useState<Partial<Numbers>>();
  const [selected, choose] = useState<string[]>([]);
  const [error, fail] = useState('');
  const [revision, reset] = useState(0);
  const { dimensions, variants } = product;
  const available = setup.attributes
    .filter((a) => !dimensions.some((d) => d.name === a.name))
    .sort(
      (a, b) =>
        Number(b.categories.includes(product.category)) -
        Number(a.categories.includes(product.category)),
    );
  function patch(index: number, change: Partial<EditableVariant>) {
    update({ variants: variants.map((v, i) => (index === i ? { ...v, ...change } : v)) });
  }
  function configure(next: Dimension[]) {
    fail('');
    const names = next.map((d) => d.name.toLowerCase());
    if (new Set(names).size !== next.length) {
      fail('Choose a different attribute name.');
      return;
    }
    update({ dimensions: next });
  }
  function regenerate() {
    try {
      const rows = generate(product, dimensions);
      const lost = variants.filter((old) => !rows.some((row) => row.id === old.id));
      if (
        lost.length &&
        !window.confirm(
          `This will replace ${lost.length} unmatched variant(s). Matching SKUs retain their data. New stock starts at zero. Continue?`,
        )
      )
        return;
      update({ variants: rows });
      choose([]);
      fail('');
      reset((n) => n + 1);
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Check the options.');
    }
  }
  return (
    <div className="grid gap-4">
      <h3>Product options</h3>
      <p className="muted">
        Use one standard SKU or combine options. Generate again after changing values.
      </p>
      {dimensions.map((d, i) => (
        <div className="attribute-row panel" key={d.name}>
          <div className="flex-1">
            <b>{d.name}</b>
            <p className="muted">
              {d.values.join(' · ')}
              {d.visual ? ' · Image galleries' : ''}
            </p>
          </div>
          <button type="button" aria-label={`Edit ${d.name}`} className="icon" onClick={() => edit(i)}>
            <Pencil size={17} />
          </button>
          <button
            type="button"
            aria-label={`Remove ${d.name}`}
            className="icon"
            onClick={() => configure(dimensions.filter((_, j) => i !== j))}
          >
            <Trash2 size={17} />
          </button>
        </div>
      ))}
      <div className="flex flex-wrap gap-3">
        <select
          className="sm:w-auto"
          aria-label="Use saved attribute"
          value=""
          onChange={(e) => {
            const a = available.find((d) => d.name === e.target.value);
            if (a) {
              const { name, display, visual, values, colours } = a;
              configure([...dimensions, { name, display, visual, values, colours }]);
            }
          }}
        >
          <option value="">Use saved attribute</option>
          {available.map((a) => (
            <option key={a.name} value={a.name}>
              {a.name}
              {a.categories.includes(product.category) ? ' · Suggested' : ''}
            </option>
          ))}
        </select>
        <Button className="ghost" onClick={() => edit(-1)}>
          <Plus size={17} />
          Add attribute
        </Button>
        <Button onClick={regenerate}>Generate variants</Button>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap gap-3 justify-between items-center mt-3">
        <label className="check-field">
          <input
            type="checkbox"
            checked={!!variants.length && selected.length === variants.length}
            onChange={(e) => choose(e.target.checked ? variants.map((v) => v.id) : [])}
          />
          Select all ({variants.length})
        </label>
        <Button className="ghost" disabled={!selected.length} onClick={() => setBulk({})}>
          Bulk edit ({selected.length})
        </Button>
      </div>
      {variants.map((v, i) => (
        <section className="product-sku" key={v.id + revision}>
          <div className="flex gap-2 items-center">
            <label className="check-field flex-1">
              <input
                type="checkbox"
                checked={selected.includes(v.id)}
                onChange={(e) =>
                  choose(e.target.checked ? [...selected, v.id] : selected.filter((id) => id !== v.id))
                }
              />
              {describe(v)}
            </label>
            <button
              type="button"
              className="icon"
              title="Variant images"
              aria-label={`Images for ${v.sku}`}
              onClick={() => images(variantScope(v.id))}
            >
              <Images size={18} />
            </button>
            <button
              type="button"
              className="icon"
              title="Remove variant"
              aria-label={`Remove ${v.sku}`}
              disabled={variants.length === 1}
              onClick={() => {
                if (window.confirm('Remove this combination?')) {
                  update({ variants: variants.filter((other) => other.id !== v.id) });
                  choose(selected.filter((id) => id !== v.id));
                }
              }}
            >
              <Trash2 size={17} />
            </button>
          </div>
          <div className="sku-fields">
            <label>
              SKU
              <input value={v.sku} maxLength={90} onChange={(e) => patch(i, { sku: e.target.value })} />
            </label>
            <Numeric
              label="Price (₹)"
              value={v.price}
              onChange={(value) => patch(i, { price: value ?? 0 })}
            />
            <Numeric label="MRP (₹)" value={v.mrp} onChange={(value) => patch(i, { mrp: value ?? 0 })} />
            <Numeric
              label="Stock"
              stock
              value={v.stock}
              onChange={(value) => patch(i, { stock: value ?? 0 })}
            />
          </div>
        </section>
      ))}
      {editing !== undefined && (
        <AttributeDialog
          initial={dimensions[editing]}
          close={() => edit(undefined)}
          onSave={async (a) => {
            const { name, display, values, visual, colours } = a;
            const next = [...dimensions];
            next[editing < 0 ? next.length : editing] = { name, display, values, visual, colours };
            configure(next);
          }}
        />
      )}
      {bulk && (
        <Dialog title="Bulk edit" onClose={() => setBulk(undefined)}>
          <div className="grid gap-4">
            <p>Update {selected.length} variants. Leave fields empty to keep existing values.</p>
            {(['price', 'mrp', 'stock'] as const).map((field) => (
              <Numeric
                key={field}
                label={field === 'stock' ? 'Stock' : field === 'mrp' ? 'MRP (₹)' : 'Price (₹)'}
                stock={field === 'stock'}
                onChange={(value) => {
                  const next = { ...bulk };
                  if (value === undefined) delete next[field];
                  else next[field] = value;
                  setBulk(next);
                }}
              />
            ))}
            <Button
              onClick={() => {
                update({
                  variants: variants.map((v) => (selected.includes(v.id) ? { ...v, ...bulk } : v)),
                });
                setBulk(undefined);
                choose([]);
                reset((n) => n + 1);
              }}
            >
              Apply changes
            </Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
