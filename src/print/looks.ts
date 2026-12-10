import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { normalizeRecipe, type Recipe } from '../../supabase/functions/_shared/recipe';
import type { Template } from './templates';

/** A look someone designed by describing it. Private to them. */
export type Look = { id: string; name: string; prompt: string | null; recipe: Recipe };

export const lookTemplate = (l: Look): Template => ({ ...normalizeRecipe(l.recipe), name: l.name, id: 'look:' + l.id });

export async function loadLooks(): Promise<Look[]> {
  const { data, error } = await supabase.from('custom_looks').select('id, name, prompt, recipe').order('created_at', { ascending: false });
  if (error) return []; // not set up yet, or offline
  return (data || []) as Look[];
}

/** Asks the AI for a look and saves it. Returns the look and how many designs are left today. */
export async function designLook(prompt: string): Promise<{ look: Look; left: number }> {
  const { data, error } = await supabase.functions.invoke('design-look', { body: { prompt } });
  if (error) {
    let msg = 'The designer isn’t reachable right now. Try again later.';
    if (error instanceof FunctionsHttpError) {
      try { msg = (await error.context.json())?.error || msg; } catch { /* keep the general message */ }
    }
    throw new Error(msg);
  }
  return data as { look: Look; left: number };
}

export async function deleteLook(id: string) {
  const { error } = await supabase.from('custom_looks').delete().eq('id', id);
  if (error) throw new Error('Couldn’t delete that look. Try again.');
}
