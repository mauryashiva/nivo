import { friendlyError } from '@nivo/api-client';
import {
  type AttributeDefinition,
  attributeDefinition,
  type Dimension,
  type ProductSetup,
} from '@nivo/types';
import { Button, Dialog } from '@nivo/ui';
import { Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { productsApi } from '@/api/products.api';
import { SearchSelect } from '@/components/shared/search-select';

export function AttributeDialog({
  initial,
  setup,
  onSave,
  close,
}: {
  initial?: Dimension;
  setup?: ProductSetup;
  onSave: (data: AttributeDefinition) => Promise<void>;
  close: () => void;
}) {
  const [values, setValues] = useState(initial?.values.join(', ') ?? '');
  const [display, setDisplay] = useState(initial?.display ?? 'Buttons');
  const [error, fail] = useState('');
  const [busy, setBusy] = useState(false);
  const options = [
    ...new Set(
      values
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ];
  const selected = setup?.attributes.find((a) => a.name === initial?.name)?.categories;
  return (
    <Dialog title={initial ? 'Edit attribute' : 'Add attribute'} onClose={close}>
      <form
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const colours =
            display === 'Swatches'
              ? Object.fromEntries(options.map((v) => [v, data.get(`tint-${v}`)]))
              : {};
          const parsed = attributeDefinition.safeParse({
            name: data.get('name'),
            values: options,
            display,
            visual: data.has('visual'),
            colours,
            categories: data.getAll('categories'),
          });
          if (!parsed.success) {
            fail('Enter a name and unique comma-separated values.');
            return;
          }
          setBusy(true);
          try {
            await onSave(parsed.data);
            close();
          } catch (e) {
            fail(friendlyError(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Attribute name
          <input
            name="name"
            required
            readOnly={!!initial && !!setup}
            placeholder="Size"
            defaultValue={initial?.name}
            maxLength={60}
          />
        </label>
        <label>
          Values, separated by commas
          <textarea
            required
            value={values}
            onChange={(e) => setValues(e.target.value)}
            placeholder="Small, Medium, Large"
          />
        </label>
        <SearchSelect
          label="Customer display"
          value={display}
          onChange={(value) => setDisplay(value as Dimension['display'])}
          options={['Buttons', 'Dropdown', 'Swatches'].map((label) => ({ value: label, label }))}
        />
        {display === 'Swatches' && (
          <div className="grid grid-cols-3 gap-2">
            {options.map((v) => (
              <label key={v}>
                {v}
                <input type="color" name={`tint-${v}`} defaultValue={initial?.colours[v]} />
              </label>
            ))}
          </div>
        )}
        <label className="check-field">
          <input type="checkbox" name="visual" defaultChecked={initial?.visual} />
          Changes product images
        </label>
        {setup && (
          <details>
            <summary>Suggest in categories</summary>
            <div className="grid gap-2 mt-3">
              {setup.categories.map((c) => (
                <label key={c.id} className="check-field">
                  <input
                    type="checkbox"
                    name="categories"
                    value={c.id}
                    defaultChecked={selected?.includes(c.id)}
                  />
                  {c.name}
                </label>
              ))}
            </div>
          </details>
        )}
        {error && <p role="alert">{error}</p>}
        <Button type="submit" disabled={busy}>
          Save attribute
        </Button>
      </form>
    </Dialog>
  );
}
export function Attributes({ setup, reload }: { setup: ProductSetup; reload: () => void }) {
  const [edit, setEdit] = useState<Dimension | null>();
  return (
    <>
      <div className="page-title">
        <h1>Attributes</h1>
        <Button onClick={() => setEdit(null)}>
          <Plus size={18} />
          Add attribute
        </Button>
      </div>
      <p className="muted mb-5">
        Reusable options for new variants. Changes here leave published products unchanged.
      </p>
      <section className="panel">
        {setup.attributes.map((a) => (
          <div className="attribute-row" key={a.name}>
            <div className="flex-1">
              <h3>{a.name}</h3>
              <p className="muted">
                {a.display} · {a.values.join(', ')}
              </p>
            </div>
            <button
              type="button"
              aria-label={`Edit ${a.name}`}
              className="icon"
              onClick={() => setEdit(a)}
            >
              <Pencil size={18} />
            </button>
          </div>
        ))}
      </section>
      {edit !== undefined && (
        <AttributeDialog
          initial={edit ?? undefined}
          setup={setup}
          close={() => setEdit(undefined)}
          onSave={async (data) => {
            await productsApi.define(data);
            reload();
          }}
        />
      )}
    </>
  );
}
