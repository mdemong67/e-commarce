import { createClient } from '@supabase/supabase-js';

// Public frontend Supabase client using Vite public environment variables or reliable project credentials
const supabaseUrl =
  ((import.meta as any).env?.VITE_SUPABASE_URL as string) ||
  'https://wksoxypwydvoeyiazmiv.supabase.co';

const supabaseAnonKey =
  ((import.meta as any).env?.VITE_SUPABASE_ANON_KEY as string) ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Indrc294eXB3eWR2b2V5aWF6bWl2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODYwNjA5ODYsImV4cCI6MjEwMTYzNjk4Nn0.Pk62cUdmkS2KlV1MivW1D25dmtSMTEnyz-zyXk8aj9w';

export const isSupabaseConfigured = () => {
  return Boolean(supabaseUrl && supabaseAnonKey);
};

export const supabase = isSupabaseConfigured()
  ? createClient(supabaseUrl, supabaseAnonKey, {
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    })
  : null;


