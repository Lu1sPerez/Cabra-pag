// Funciones de cliente para administrar categorías y productos.
import { createClient } from '@/lib/supabase/browser';

export type AdminCategory = { id: string; name: string; sort_order: number };
export type AdminProduct = {
  id: string;
  category_id: string;
  name: string;
  price: number;
  cost: number | null;
  is_active: boolean;
};

export async function getCatalog() {
  const supabase = createClient();
  const [cats, prods] = await Promise.all([
    supabase.from('categories').select('id, name, sort_order').order('sort_order').order('name'),
    supabase.from('products').select('id, category_id, name, price, cost, is_active').order('name'),
  ]);

  if (cats.error) throw cats.error;
  if (prods.error) throw prods.error;

  return {
    categories: (cats.data ?? []) as AdminCategory[],
    products: (prods.data ?? []).map((p) => ({
      ...p,
      price: Number(p.price),
      cost: p.cost == null ? null : Number(p.cost),
      is_active: p.is_active ?? true,
    })) as AdminProduct[],
  };
}

export async function createCategory(name: string, sort_order: number) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('categories')
    .insert({ name, sort_order })
    .select('id, name, sort_order')
    .single();
  if (error) throw error;
  return data as AdminCategory;
}

export async function renameCategory(id: string, name: string) {
  const supabase = createClient();
  const { error } = await supabase.from('categories').update({ name }).eq('id', id);
  if (error) throw error;
}

export async function deleteCategory(id: string) {
  const supabase = createClient();
  const { error } = await supabase.from('categories').delete().eq('id', id);
  if (error) throw error;
}

export async function saveCategoryOrder(items: { id: string; sort_order: number }[]) {
  const supabase = createClient();
  const results = await Promise.all(
    items.map((i) => supabase.from('categories').update({ sort_order: i.sort_order }).eq('id', i.id))
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) throw failed.error;
}

export async function createProduct(input: { category_id: string; name: string; price: number }) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('products')
    .insert({ ...input, is_active: true })
    .select('id, category_id, name, price, cost, is_active')
    .single();
  if (error) throw error;
  return {
    ...data,
    price: Number(data.price),
    cost: data.cost == null ? null : Number(data.cost),
  } as AdminProduct;
}

export async function updateProduct(id: string, patch: Partial<Omit<AdminProduct, 'id'>>) {
  const supabase = createClient();
  const { error } = await supabase.from('products').update(patch).eq('id', id);
  if (error) throw error;
}

// --- Encargado con PIN (también sirve para el admin) -------------------------
// Pasan por funciones de la base que controlan el permiso y anotan quién hizo el cambio.

export async function saveProductAsStaff(
  id: string | null,
  input: { category_id: string; name: string; price: number },
  staffToken: string | null
) {
  const supabase = createClient();
  const { data, error } = await supabase.rpc('staff_save_product', {
    p_id: id,
    p_category_id: input.category_id,
    p_name: input.name,
    p_price: input.price,
    p_staff_token: staffToken,
  });
  if (error) throw error;
  const p = data as any;
  return {
    ...p,
    price: Number(p.price),
    cost: p.cost == null ? null : Number(p.cost),
    is_active: p.is_active ?? true,
  } as AdminProduct;
}

export async function setProductActiveAsStaff(id: string, active: boolean, staffToken: string | null) {
  const supabase = createClient();
  const { error } = await supabase.rpc('staff_set_product_active', {
    p_id: id,
    p_active: active,
    p_staff_token: staffToken,
  });
  if (error) throw error;
}

// --- Registro de cambios (solo admin) ----------------------------------------

export type ProductChange = {
  id: string;
  field: 'alta' | 'precio' | 'nombre' | 'categoria' | 'estado' | 'costo';
  old_value: string | null;
  new_value: string | null;
  created_at: string;
  product: string;
  who: string;
};

export async function getProductChanges(limit = 60) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('product_changes')
    .select('id, field, old_value, new_value, by_admin, created_at, product:products(name), staff:staff(name)')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []).map((c: any) => ({
    id: c.id,
    field: c.field,
    old_value: c.old_value,
    new_value: c.new_value,
    created_at: c.created_at,
    product: c.product?.name ?? 'Producto',
    who: c.staff?.name ?? (c.by_admin ? 'Admin' : 'Sistema'),
  })) as ProductChange[];
}
