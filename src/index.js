require('dotenv').config();
const express = require('express');
const { fetchYesterdayData } = require('./mongo');
const { getAuthUrl, exchangeCodeForTokens, appendToZohoSheet } = require('./zoho');

const app = express();
const PORT = process.env.PORT || 3000;

/**
 * GET /zoho/auth
 * Step 1: Redirect user to Zoho to grant access.
 * Only needed once (or when refresh token expires).
 */
app.get('/zoho/auth', (req, res) => {
  const url = getAuthUrl();
  res.redirect(url);
});

/**
 * GET /zoho/callback
 * Step 2: Zoho redirects here with ?code=...
 * Exchanges code for tokens and persists the refresh token.
 */
app.get('/zoho/callback', async (req, res) => {
  const { code } = req.query;
  const accountsServerUrl = req.query['accounts-server'];
  if (!code) return res.status(400).send('Missing authorization code');

  try {
    const tokens = await exchangeCodeForTokens(code, accountsServerUrl);
    res.send(`
      <h2>Zoho authorization successful</h2>
      <p>Refresh token saved. You can now call <a href="/sync">/sync</a>.</p>
      <pre>${JSON.stringify(tokens, null, 2)}</pre>
    `);
  } catch (err) {
    res.status(500).send(`Token exchange failed: ${err.message}`);
  }
});

/**
 * GET /sync
 * Fetches yesterday's data from MongoDB and appends to Zoho Sheet.
 */
app.get('/sync', async (req, res) => {
  try {
    console.log('Fetching yesterday data from MongoDB...');
    const { result, date } = await fetchYesterdayData();

    if (!result.length) {
      return res.json({ success: true, message: `No data found for ${date}`, count: 0 });
    }

    console.log(`Found ${result.length} records for ${date}. Appending to Zoho Sheet...`);
    const zohoResponse = await appendToZohoSheet(result);

    return res.json({ success: true, date, count: result.length, zoho: zohoResponse });
  } catch (err) {
    console.error('Sync failed:', err.message);
    return res.status(500).json({ success: false, error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`\nServer running on http://localhost:${PORT}`);
  console.log(`1. Authorize Zoho : http://localhost:${PORT}/zoho/auth  (one-time)`);
  console.log(`2. Run sync       : http://localhost:${PORT}/sync\n`);
});
