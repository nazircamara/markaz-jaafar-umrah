if (!window.supabase?.createClient) {
  console.error("Supabase SDK failed to load; data features are unavailable.");
} else {
  const SUPABASE_URL = "https://trxorbbshaqpsbnfbnml.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_SZzcG7GlzCkPZRCFhbLDgQ_rA01_t2X";

  window.supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY
  );
}