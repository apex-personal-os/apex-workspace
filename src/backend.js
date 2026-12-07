import { createClient } from '@supabase/supabase-js';
const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key } = import.meta.env;
const productionUrl = 'https://uxdwobsyacutuuzcbfsi.supabase.co';
const allowed = !import.meta.env.PROD || url === productionUrl;
export const backend = allowed && url && key ? createClient(url, key, { auth: { flowType: 'pkce' } }) : null;

export function signIn() {
  sessionStorage.setItem('apex:return', location.hash);
  const redirectTo = new URL(location.pathname, location.origin).href;
  return backend.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
}

export async function listRecords() {
  const { data, error } = await backend.from('apex_workspace_records').select().is('archived_at', null).order('created_at');
  if (error) throw error;
  return data;
}

export async function saveRecord(record, owner) {
  const query = backend.from('apex_workspace_records');
  const { id, ...fields } = record;
  const result = id
    ? await query.update(fields).eq('id', id).select().single()
    : await query.insert({ ...fields, owner_id: owner }).select().single();
  if (result.error) throw result.error;
  return result.data;
}

export async function archiveRecord(id) {
  const { error } = await backend.from('apex_workspace_records').update({ archived_at: new Date().toISOString() }).eq('id', id).select().single();
  if (error) throw error;
}
