'use strict';
require('dotenv').config();
const app = require('./app');
const store = require('./services/store');

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`AZ Fashion Store API listening on http://localhost:${PORT} (mode: ${store.mode})`);
  if (store.mode === 'local') {
    console.log('Local JSON data mode — set SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY for production.');
  }
});
