import 'server-only';
import { env } from './env';
import { db } from './supabase';
import { signedUrl, updateRow } from './service';
import { quoteEnginePayload } from './quote-engine-payload';
import type { QuoteRow } from './sync';

// Sends a lead to the Markhor Patches admin (markhorpatches.com → Admin → Instant quote), which creates the
// customer, opportunity and quote request with the artwork, and answers with the quote workspace URL.
// Only leads of the Markhor Patches account are sent (QUOTE_ENGINE_ACCOUNT, default markhor-patches).
// Turned off until QUOTE_ENGINE_KEY is set. Never throws.

const LINK_SECONDS = 24 * 3600; // the admin copies the files right away; a day covers retries

export const quoteEngineConfigured = () => !!env.quoteEngineKey();

let accountIdCache: string | null | undefined;
export async function quoteEngineAccountId(): Promise<string | null> {
  if (accountIdCache !== undefined) return accountIdCache;
  const { data } = await db().from('crm_accounts').select('id').eq('slug', env.quoteEngineAccount()).maybeSingle();
  accountIdCache = (data as { id: string } | null)?.id ?? null;
  return accountIdCache;
}

type Row = QuoteRow & { account_id?: string | null; quote_engine_synced_at?: string | null };

export async function sendToQuoteEngine(row: Row): Promise<{ ok: true; url: string; id: string } | { ok: false; error: string }> {
  const key = env.quoteEngineKey();
  if (!key) return { ok: false, error: 'The quote engine is not connected yet (QUOTE_ENGINE_KEY).' };
  const account = await quoteEngineAccountId();
  // This CRM holds every client's leads: only the Markhor account's leads may ever be sent.
  if (!account || row.account_id !== account) return { ok: false, error: 'This lead belongs to another client account.' };
  try {
    const files = [];
    for (const f of row.files || []) {
      const url = await signedUrl(f.path, LINK_SECONDS);
      if (url) files.push({ name: f.name, ext: f.ext, url });
    }
    const res = await fetch(env.quoteEngineUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify(quoteEnginePayload(row, files, env.quoteEngineCrmUrl())),
      signal: AbortSignal.timeout(55_000),
    });
    const data = (await res.json().catch(() => ({}))) as { id?: string; url?: string; error?: string };
    if (!res.ok || !data.id || !data.url) throw new Error(`Quote engine answered ${res.status}: ${data.error || 'no id'}`);
    // The columns may not exist until the SQL in supabase/schema.sql has been run; the send still counts.
    await updateRow(row.id, { quote_engine_synced_at: new Date().toISOString(), quote_engine_opp_id: data.id, quote_engine_error: null }).catch(() => undefined);
    return { ok: true, url: data.url, id: data.id };
  } catch (e) {
    const msg = (e instanceof Error ? e.message : String(e)).slice(0, 500);
    console.error('quote engine send failed', msg);
    await updateRow(row.id, { quote_engine_error: msg }).catch(() => undefined);
    return { ok: false, error: msg };
  }
}

// Leads the admin does not have yet, oldest first. Needs the quote_engine_* columns.
// `days` limits how far back the daily cron looks; the CRM's "Send all leads" button passes null.
export async function syncPendingToQuoteEngine(limit = 15, opts: { days?: number | null; budgetMs?: number } = {}): Promise<number> {
  return (await syncLeadsToQuoteEngine(limit, opts)).sent;
}

export async function syncLeadsToQuoteEngine(limit: number, { days = 30, budgetMs = 45_000 }: { days?: number | null; budgetMs?: number } = {}): Promise<{ sent: number; failed: number; remaining: number }> {
  if (!quoteEngineConfigured()) return { sent: 0, failed: 0, remaining: 0 };
  const account = await quoteEngineAccountId();
  if (!account) return { sent: 0, failed: 0, remaining: 0 };
  const pending = () => {
    let q = db().from('quote_requests').select('*', { count: 'exact' }).is('quote_engine_synced_at', null);
    if (days) q = q.gte('created_at', new Date(Date.now() - days * 24 * 3600000).toISOString());
    return q.eq('account_id', account);
  };
  const { data, error } = await pending().order('created_at').limit(limit);
  if (error) return { sent: 0, failed: 0, remaining: 0 }; // columns not added yet
  const started = Date.now();
  let sent = 0;
  let failed = 0;
  for (const row of data || []) {
    if (Date.now() - started > budgetMs) break;
    if ((await sendToQuoteEngine(row as Row)).ok) sent++;
    else failed++;
  }
  const { count } = await pending().limit(1);
  return { sent, failed, remaining: Math.max(0, (count ?? 0) - failed) };
}
