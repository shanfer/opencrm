export interface LeadScoreInput {
  email?: string | null;
  phone?: string | null;
  company?: string | null;
  source?: string | null;
  status?: string | null;
  rating?: string | null;
}

// Simple, explainable scoring (0-100). Replace with your own model if needed.
export function scoreLead(l: LeadScoreInput): number {
  let s = 0;
  if (l.email) s += 15;
  if (l.phone) s += 10;
  if (l.company) s += 10;
  const src = (l.source || '').toLowerCase();
  if (src === 'referral') s += 25;
  else if (src === 'web' || src === 'website') s += 10;
  else if (src === 'event') s += 15;
  else if (src) s += 5;
  const rating = (l.rating || '').toLowerCase();
  if (rating === 'hot') s += 20;
  else if (rating === 'warm') s += 10;
  const st = l.status || 'New';
  if (st === 'Contacted' || st === 'Working') s += 10;
  if (st === 'Qualified') s += 30;
  if (st === 'Unqualified') s = Math.max(0, s - 30);
  return Math.max(0, Math.min(100, s));
}
