'use client';

// Quitar o cambiar un producto que ya se envió a barra/cocina.
// Lo usa el encargado (o el admin); el motivo queda registrado y se ve en el historial de ventas.
import { useEffect, useMemo, useRef, useState, type Ref } from 'react';
import { ArrowRight, Minus, Plus, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { money } from '@/components/salon/MenuBoard';
import { modifyOrderItem, type Product, type SentItem } from '@/actions/order-actions';

const REASONS = ['Error de carga', 'El cliente cambió de idea', 'Producto agotado', 'Reclamo o devolución'];

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

export default function ItemEditor({
  item,
  products,
  onlyItem,
  placeName,
  staffToken,
  onClose,
  onDone,
  onSessionError,
}: {
  item: SentItem;
  products: Product[];
  onlyItem: boolean; // es la única línea de la cuenta
  placeName: string; // "S2" o "Mostrador #7": para el aviso de anulación
  staffToken: string | null;
  onClose: () => void;
  onDone: (result: { canceled: boolean; text: string }) => void;
  onSessionError: (e: unknown) => boolean;
}) {
  const name = item.products?.name ?? 'Producto';
  const unitPrice = Number(item.unit_price ?? 0);

  const [action, setAction] = useState<'quitar' | 'cambiar'>('cambiar');
  const [qty, setQty] = useState(item.quantity);
  const [search, setSearch] = useState('');
  const [newProduct, setNewProduct] = useState<Product | null>(null);
  const [reasonChip, setReasonChip] = useState<string | null>(null);
  const [detail, setDetail] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);
  const firstRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    firstRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busyRef.current) onClose();
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const options = useMemo(() => {
    const q = normalize(search.trim());
    return products.filter((p) => p.id !== item.product_id && (!q || normalize(p.name).includes(q)));
  }, [products, search, item.product_id]);

  const reason = [reasonChip, detail.trim()].filter(Boolean).join(' · ');
  const removesAll = qty === item.quantity;
  const cancelsOrder = action === 'quitar' && removesAll && onlyItem;
  const diff = action === 'cambiar' && newProduct ? (Number(newProduct.price) - unitPrice) * qty : -unitPrice * qty;
  const ready = reason.length >= 3 && (action === 'quitar' || !!newProduct);

  const confirm = async () => {
    if (!ready || busyRef.current) return;
    busyRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const r = await modifyOrderItem({
        itemId: item.id,
        action,
        quantity: qty,
        newProductId: newProduct?.id ?? null,
        reason,
        staffToken,
      });
      const what = `${qty} ${name}`;
      onDone({
        canceled: r.canceled,
        text: r.canceled
          ? `Se quitó ${what}. No quedaron productos: la cuenta de ${placeName} se anuló.`
          : action === 'quitar'
            ? `Se quitó ${what}.`
            : `Se cambió ${what} por ${newProduct?.name}.`,
      });
    } catch (e: any) {
      console.error(e);
      if (onSessionError(e)) return;
      setError(e?.message ?? 'No se pudo guardar el cambio.');
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  };

  const tab = (value: 'quitar' | 'cambiar', label: string, ref?: Ref<HTMLButtonElement>) => (
    <button
      ref={ref}
      type="button"
      role="radio"
      aria-checked={action === value}
      onClick={() => {
        setAction(value);
        setError(null);
      }}
      className={cn(
        'h-11 flex-1 rounded-lg text-sm font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
        action === value ? 'bg-surface text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'
      )}
    >
      {label}
    </button>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-6" onClick={() => !busyRef.current && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="item-editor-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl bg-surface shadow-xl sm:max-w-[560px] sm:rounded-2xl"
      >
        <header className="flex items-start justify-between gap-3 border-b px-5 pb-4 pt-5">
          <div>
            <h2 id="item-editor-title" className="font-display text-xl font-extrabold text-slate-900">
              Modificar producto enviado
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              <strong className="text-slate-900">
                {item.quantity} × {name}
              </strong>{' '}
              · {money(unitPrice * item.quantity)}
              {item.notes ? <span className="italic"> · {item.notes}</span> : null}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Cerrar"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X size={20} />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <div role="radiogroup" aria-label="Qué hacer" className="flex gap-1 rounded-xl bg-slate-100 p-1">
            {tab('cambiar', 'Cambiar por otro', firstRef)}
            {tab('quitar', 'Quitar')}
          </div>

          {item.quantity > 1 && (
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-bold text-slate-900">
                ¿Cuántos {action === 'quitar' ? 'quitar' : 'cambiar'}?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  disabled={qty <= 1}
                  aria-label="Uno menos"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border text-slate-900 hover:bg-slate-100 disabled:opacity-40"
                >
                  <Minus size={16} />
                </button>
                <span className="w-14 text-center font-display text-lg font-bold tabular-nums text-slate-900" aria-live="polite">
                  {qty} de {item.quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(item.quantity, q + 1))}
                  disabled={qty >= item.quantity}
                  aria-label="Uno más"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border text-slate-900 hover:bg-slate-100 disabled:opacity-40"
                >
                  <Plus size={16} />
                </button>
              </div>
            </div>
          )}

          {action === 'cambiar' && (
            <section aria-label="Producto nuevo" className="space-y-2">
              <p className="text-[11px] font-extrabold tracking-[0.08em] text-slate-500">PRODUCTO NUEVO</p>
              <label className="flex h-11 items-center gap-2 rounded-xl border bg-slate-50 px-3">
                <Search size={18} className="text-slate-500" aria-hidden="true" />
                <span className="sr-only">Buscar producto nuevo</span>
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar producto"
                  className="w-full bg-transparent text-sm text-slate-900 outline-none"
                />
              </label>
              <ul className="max-h-[220px] space-y-1 overflow-y-auto rounded-xl border p-1" role="listbox" aria-label="Productos">
                {options.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">Ningún producto coincide.</li>}
                {options.map((p) => {
                  const selected = newProduct?.id === p.id;
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => setNewProduct(p)}
                        className={cn(
                          'flex min-h-[44px] w-full items-center justify-between gap-3 rounded-lg px-3 text-left text-sm',
                          selected ? 'bg-blue-600 font-bold text-white' : 'text-slate-900 hover:bg-slate-100'
                        )}
                      >
                        <span>{p.name}</span>
                        <span className="shrink-0 tabular-nums">{money(Number(p.price))}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section aria-label="Motivo" className="space-y-2">
            <p className="text-[11px] font-extrabold tracking-[0.08em] text-slate-500">MOTIVO (OBLIGATORIO)</p>
            <div className="flex flex-wrap gap-2">
              {REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={reasonChip === r}
                  onClick={() => setReasonChip((c) => (c === r ? null : r))}
                  className={cn(
                    'h-10 rounded-lg border px-3 text-sm font-bold',
                    reasonChip === r ? 'border-blue-600 bg-blue-600 text-white' : 'text-slate-900 hover:bg-slate-100'
                  )}
                >
                  {r}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              maxLength={120}
              placeholder={reasonChip ? 'Detalle (opcional)' : 'U otro motivo'}
              aria-label="Detalle del motivo"
              className="h-11 w-full rounded-xl border bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
            />
          </section>

          {cancelsOrder && (
            <p className="rounded-xl bg-cuenta/15 px-4 py-3 text-sm font-semibold text-slate-900">
              Es lo único que tiene la cuenta: al quitarlo, la cuenta de {placeName} se anula
              {placeName.startsWith('Mostrador') ? '.' : ' y la mesa queda libre.'}
            </p>
          )}
        </div>

        <footer className="space-y-3 border-t px-5 pb-5 pt-4">
          {error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
              {error}
            </p>
          )}
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-500">La cuenta {diff >= 0 ? 'sube' : 'baja'}</span>
            <strong className="tabular-nums text-slate-900">
              {diff >= 0 ? '+ ' : '− '}
              {money(Math.abs(diff))}
            </strong>
          </div>
          <div className="grid grid-cols-[auto_1fr] gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="h-12 rounded-xl border px-5 text-sm font-bold text-slate-900 hover:bg-slate-100 disabled:opacity-40"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={confirm}
              disabled={!ready || saving}
              className={cn(
                'flex h-12 items-center justify-center gap-2 rounded-xl px-4 text-sm font-extrabold text-white disabled:opacity-40',
                action === 'quitar' ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'
              )}
            >
              {saving ? (
                'Guardando…'
              ) : action === 'quitar' ? (
                `Quitar ${qty} ${name}`
              ) : newProduct ? (
                <>
                  <span className="truncate">
                    {qty} {name}
                  </span>
                  <ArrowRight size={16} className="shrink-0" aria-hidden="true" />
                  <span className="truncate">{newProduct.name}</span>
                </>
              ) : (
                'Elige el producto nuevo'
              )}
            </button>
          </div>
          {!ready && !saving && (
            <p className="text-center text-xs text-slate-500">
              {action === 'cambiar' && !newProduct ? 'Elige el producto nuevo y el motivo.' : 'Elige o escribe el motivo.'}
            </p>
          )}
        </footer>
      </div>
    </div>
  );
}
