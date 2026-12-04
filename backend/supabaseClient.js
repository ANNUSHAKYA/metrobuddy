const { createClient } = require('@supabase/supabase-js');
const { isProduction } = require('./config/env');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = isProduction()
  ? process.env.SUPABASE_SERVICE_ROLE_KEY
  : (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY);

if (!supabaseUrl || !supabaseKey) {
  const msg = 'Supabase credentials (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY) missing from environment variables.';
  if (isProduction()) {
    throw new Error(`FATAL: ${msg}`);
  }
  console.warn(`⚠️  ${msg}`);
}

const supabase = supabaseUrl && supabaseKey
  ? createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    })
  : null;

module.exports = supabase;
