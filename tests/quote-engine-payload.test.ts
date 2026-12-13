import { describe, expect, it } from 'vitest';
import { quoteEnginePayload } from '@/lib/quote-engine-payload';
import type { QuoteRow } from '@/lib/sync';

const row = {
  id: 'r1', created_at: '2026-10-11T12:00:00Z', verify_code: 'MKP-123456', whatsapp_verified_at: null,
  first_name: 'Jane', last_name: 'Doe', business: 'Acme', email: 'jane@acme.com', phone_e164: '+15705550100', contact_method: 'WhatsApp',
  patch_type: 'pvc', quantity: '100 to 249', width: '3', height: '2', size_unsure: false, backing: 'Velcro',
  deadline: 'ASAP', deadline_date: null, notes: 'Gold border', no_artwork: false,
  lead_score: 80, lead_grade: 'Very high', tags: ['meta'], tracking: { utm_source: 'facebook' },
} as unknown as QuoteRow;

describe('quote engine payload', () => {
  it('carries the lead, a link back to the CRM and the artwork links', () => {
    const files = Array.from({ length: 12 }, (_, i) => ({ name: `a${i}.png`, ext: 'png', url: `https://x.supabase.co/a${i}.png` }));
    const p = quoteEnginePayload(row, files, 'https://crm.madvertlabs.com/patches/');
    expect(p.leadId).toBe('r1');
    expect(p.crmUrl).toBe('https://crm.madvertlabs.com/patches/lead/r1');
    expect(p.lead).toMatchObject({ firstName: 'Jane', email: 'jane@acme.com', patchType: 'pvc', quantity: '100 to 249', backing: 'Velcro', tags: ['meta'] });
    expect(p.files).toHaveLength(10);
  });

  it('defaults missing tags and tracking', () => {
    const p = quoteEnginePayload({ ...row, tags: null, tracking: null } as unknown as QuoteRow, [], 'https://crm.example');
    expect(p.lead.tags).toEqual([]);
    expect(p.lead.tracking).toEqual({});
  });
});
