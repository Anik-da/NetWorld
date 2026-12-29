import { createClient } from '@supabase/supabase-js';

const FALLBACK_SUPABASE_URL = 'https://lnggkbmrhbrbpxptjlgf.supabase.co';
const FALLBACK_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_TF78u3ezX-_-uQfhFJFDDA_dypBxPhq';

export const SUPABASE_URL =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || FALLBACK_SUPABASE_URL;

export const SUPABASE_PUBLISHABLE_KEY =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ||
  FALLBACK_SUPABASE_PUBLISHABLE_KEY;

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

export interface FeedbackSubmission {
  user_id?: string | null;
  user_name: string;
  user_email?: string | null;
  user_role: 'Founder' | 'Co-Founder' | 'Explorer';
  rating: number;
  favorite_parts: string[];
  improvements: string;
  bug_report?: string | null;
  would_return?: boolean | null;
  device_type?: string | null;
}

export interface FeedbackRow extends FeedbackSubmission {
  id: string;
  created_at: string;
}

export async function submitFeedback(entry: FeedbackSubmission): Promise<{ ok: boolean; error?: string }> {
  try {
    const { error } = await supabase.from('feedback').insert({
      user_id: entry.user_id || null,
      user_name: entry.user_name.slice(0, 80),
      user_email: entry.user_email || null,
      user_role: entry.user_role,
      rating: Math.max(1, Math.min(5, Math.round(entry.rating))),
      favorite_parts: entry.favorite_parts.slice(0, 8),
      improvements: entry.improvements.trim().slice(0, 1200),
      bug_report: entry.bug_report?.trim().slice(0, 600) || null,
      would_return: entry.would_return ?? null,
      device_type: entry.device_type || null,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Could not submit feedback.' };
  }
}

export async function fetchAllFeedback(): Promise<{ data: FeedbackRow[]; error?: string }> {
  try {
    const { data, error } = await supabase
      .from('feedback')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(250);
    if (error) return { data: [], error: error.message };
    return { data: (data || []) as FeedbackRow[] };
  } catch (err: any) {
    return { data: [], error: err?.message || 'Could not load feedback.' };
  }
}
