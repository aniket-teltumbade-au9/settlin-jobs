require('dotenv').config();
const express = require('express');
const { fetchYesterdayData } = require('./mongo');
const { appendToZohoSheet } = require('./zoho');

const app = express();
const PORT = process.env.PORT || 3000;

/**
 * GET /sync
 * Fetches yesterday's conversation data from MongoDB
 * and appends it to the configured Zoho Sheet.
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

    return res.json({
      success: true,
      date,
      count: result.length,
      zoho: zohoResponse,
    });
  } catch (err) {
    console.error('Sync failed:', err.message);
    return res.status(500).json({ success: false, error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`Trigger sync: GET http://localhost:${PORT}/sync`);
});
