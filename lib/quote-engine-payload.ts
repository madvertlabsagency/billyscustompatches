// Pure: the lead payload sent to the Markhor Patches admin (markhorpatches.com) for instant quotes.
// Kept free of server imports so it can be unit-tested.
import type { QuoteRow } from './sync';

export type QuoteEngineFile = { name: string; ext: string; url: string };

export function quoteEnginePayload(row: QuoteRow, files: QuoteEngineFile[], crmUrl: string) {
  return {
    leadId: row.id,
    crmUrl: `${crmUrl.replace(/\/$/, '')}/lead/${row.id}`,
    lead: {
      verifyCode: row.verify_code,
      createdAt: row.created_at,
      firstName: row.first_name,
      lastName: row.last_name,
      business: row.business,
      email: row.email,
      phone: row.phone_e164,
      contactMethod: row.contact_method,
      patchType: row.patch_type,
      quantity: row.quantity,
      width: row.width,
      height: row.height,
      sizeUnsure: row.size_unsure,
      backing: row.backing,
      deadline: row.deadline,
      deadlineDate: row.deadline_date,
      notes: row.notes,
      noArtwork: row.no_artwork,
      leadScore: row.lead_score,
      leadGrade: row.lead_grade,
      tags: row.tags || [],
      tracking: row.tracking || {},
      whatsappVerifiedAt: row.whatsapp_verified_at,
    },
    files: files.slice(0, 10),
  };
}
