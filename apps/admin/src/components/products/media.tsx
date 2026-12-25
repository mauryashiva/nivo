import { friendlyError } from '@nivo/api-client';
import { filePrefix, type ProductMedia } from '@nivo/types';
import { Button, Dialog, Photo } from '@nivo/ui';
import { ArrowLeft, ArrowRight, ImagePlus, Maximize2, RefreshCw, Star, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { inventoryApi } from '@/api/inventory.api';
import { previewUrl } from '@/api/products.api';
import { scopes } from '@/lib/products';
import type { EditorProps } from '@/types/products';

export function Media({
  product,
  update,
  busy,
  uploading,
  initial,
}: { busy: boolean; uploading: (state: boolean) => void; initial?: string } & EditorProps) {
  const groups = scopes(product);
  const [target, setTarget] = useState(initial ?? 'all');
  const [error, fail] = useState('');
  const [dialog, show] = useState<{ kind: 'preview' | 'remove'; index: number }>();
  const drag = useRef<number | null>(null);
  const files = useRef<HTMLInputElement>(null);
  const replace = useRef<number | null>(null);
  const images = product.media.filter((m) => m.scope === target);
  const current = dialog && images[dialog.index];
  const unused = [...new Set(product.media.filter((m) => !groups.has(m.scope)).map((m) => m.scope))];
  const library = [
    ...new Map(
      product.media.filter((m) => !images.some((i) => i.src === m.src)).map((m) => [m.src, m]),
    ).values(),
  ];
  function save(next: ProductMedia[]) {
    update({ media: [...product.media.filter((m) => m.scope !== target), ...next] });
  }
  function patch(index: number, values: Partial<ProductMedia>) {
    save(images.map((image, i) => (i === index ? { ...image, ...values } : image)));
  }
  function reorder(index: number, to: number) {
    const copy = [...images];
    const [image] = copy.splice(index, 1);
    if (image) {
      copy.splice(to, 0, image);
      save(copy);
    }
  }
  async function upload(selected: File[], index: number | null) {
    if (!selected.length || busy) return;
    fail('');
    uploading(true);
    const added: ProductMedia[] = [];
    try {
      for (const file of index === null ? selected : selected.slice(0, 1)) {
        const { id } = await inventoryApi.upload(file);
        added.push({ src: filePrefix + id, scope: target, alt: '' });
      }
    } catch (e) {
      fail(friendlyError(e));
    } finally {
      if (index === null && added.length) save([...images, ...added]);
      else if (index !== null && added[0]) patch(index, { src: added[0].src });
      uploading(false);
    }
  }
  function browse(index: number | null) {
    replace.current = index;
    if (files.current) {
      files.current.multiple = index === null;
      files.current.click();
    }
  }
  return (
    <fieldset disabled={busy} className="grid gap-5 min-w-0">
      <label>
        Gallery
        <select value={target} onChange={(e) => setTarget(e.target.value)}>
          {[...groups].map(([scope, label]) => (
            <option key={scope} value={scope}>
              {label} ({product.media.filter((m) => m.scope === scope).length})
            </option>
          ))}
          {unused.map((s) => (
            <option value={s} key={s}>
              Unassigned · {s}
            </option>
          ))}
        </select>
      </label>
      {unused.length > 0 && (
        <p role="alert">
          Some options were removed. Reassign their images from the unassigned galleries.
        </p>
      )}
      <p className="muted">
        The first image is the cover. A variant gallery overrides shared option images, then the default
        gallery.
      </p>
      <input
        hidden
        className="hidden"
        ref={files}
        type="file"
        aria-label="Upload product images"
        accept="image/png,image/jpeg,image/webp"
        multiple
        onChange={(e) => {
          void upload(Array.from(e.target.files ?? []), replace.current);
          e.target.value = '';
        }}
      />
      <button
        type="button"
        className="drop-zone"
        onClick={() => browse(null)}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void upload(Array.from(e.dataTransfer.files), null);
        }}
      >
        <ImagePlus />
        <b>{busy ? 'Uploading…' : 'Upload images'}</b>
        <span className="muted">Drop files here or browse · JPG, PNG, WebP</span>
      </button>
      {error && <p role="alert">{error}</p>}
      <div className="gallery-grid">
        {images.map((m, i) => (
          <article
            className="panel p-3 grid gap-3"
            key={m.src}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData('text/plain', String(i));
              drag.current = i;
            }}
            onDragEnd={() => {
              drag.current = null;
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (drag.current !== null) reorder(drag.current, i);
              drag.current = null;
            }}
          >
            <button
              type="button"
              className="art relative p-4"
              aria-label={`Preview image ${i + 1}`}
              onClick={() => show({ kind: 'preview', index: i })}
            >
              <Photo src={previewUrl(m.src)} alt={m.alt} />
              <Maximize2 className="absolute top-3 right-3" size={16} />
              {i === 0 && <b className="absolute left-2 top-2 status text-positive">Main</b>}
            </button>
            <label>
              Alternative text
              <input
                maxLength={180}
                value={m.alt}
                onChange={(e) => patch(i, { alt: e.target.value })}
                placeholder="Describe the view"
              />
            </label>
            <label>
              Assign to
              <select
                value={target}
                onChange={(e) => {
                  const dest = e.target.value;
                  if (product.media.some((x) => x.src === m.src && x.scope === dest)) {
                    fail('This image is already in that gallery.');
                    return;
                  }
                  patch(i, { scope: dest });
                  setTarget(dest);
                  fail('');
                }}
              >
                {!groups.has(target) && <option value={target}>Unassigned</option>}
                {[...groups].map(([scope, label]) => (
                  <option key={scope} value={scope}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <div className="media-actions">
              <button
                type="button"
                title="Set as main"
                aria-label="Set as main"
                disabled={!i}
                onClick={() => reorder(i, 0)}
              >
                <Star size={17} />
              </button>
              <button
                type="button"
                title="Move earlier"
                aria-label="Move earlier"
                disabled={!i}
                onClick={() => reorder(i, i - 1)}
              >
                <ArrowLeft size={17} />
              </button>
              <button
                type="button"
                title="Move later"
                aria-label="Move later"
                disabled={i === images.length - 1}
                onClick={() => reorder(i, i + 1)}
              >
                <ArrowRight size={17} />
              </button>
              <button
                type="button"
                title="Replace image"
                aria-label="Replace image"
                onClick={() => browse(i)}
              >
                <RefreshCw size={17} />
              </button>
              <button
                type="button"
                title="Remove image"
                aria-label="Remove image"
                className="text-negative"
                onClick={() => show({ kind: 'remove', index: i })}
              >
                <Trash2 size={17} />
              </button>
            </div>
          </article>
        ))}
      </div>
      {!!library.length && (
        <div>
          <h3>Reuse an image</h3>
          <p className="muted my-2">Select an image from another gallery to share it here.</p>
          <div className="flex flex-wrap gap-2">
            {library.map((m, i) => (
              <button
                key={m.src}
                type="button"
                className="art size-20 p-2"
                aria-label={`Reuse image ${i + 1}`}
                onClick={() => save([...images, { ...m, scope: target }])}
              >
                <Photo src={previewUrl(m.src)} alt={m.alt} />
              </button>
            ))}
          </div>
        </div>
      )}
      {dialog && current && (
        <Dialog
          title={dialog.kind === 'preview' ? 'Image preview' : 'Remove this image?'}
          onClose={() => show(undefined)}
        >
          {dialog.kind === 'preview' ? (
            <Photo className="w-full" src={previewUrl(current.src)} alt={current.alt} />
          ) : (
            <>
              <p>
                Remove this image from the selected gallery? Other galleries using it will keep their
                copies.
              </p>
              <div className="mt-5 flex flex-wrap gap-3 justify-end">
                <Button className="ghost" onClick={() => show(undefined)}>
                  Cancel
                </Button>
                <Button
                  onClick={() => {
                    save(images.filter((_, i) => i !== dialog.index));
                    show(undefined);
                  }}
                >
                  Remove image
                </Button>
              </div>
            </>
          )}
        </Dialog>
      )}
    </fieldset>
  );
}
