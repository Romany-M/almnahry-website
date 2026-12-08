import { createClient } from '@supabase/supabase-js';

const env = (import.meta as any).env ?? {};

// المفتاح هنا publishable (عام وآمن). الحماية الفعلية من سياسات RLS في Supabase.
// ممنوع وضع secret key في أي ملف من الموقع.
const SUPABASE_URL: string = env.VITE_SUPABASE_URL || 'https://oogqlvcrirutzctxksrh.supabase.co';
const SUPABASE_KEY: string =
  env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_e24cuE9Ip-UeKSHMzSbvPg_TP-QPbtC';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
export const MEDIA_BUCKET = 'media';
