const axios = require('axios');

const ZOHO_API_BASE = 'https://sheet.zoho.com/api/v2';

/**
 * Appends rows to a Zoho Sheet starting at the configured range.
 * Each result row becomes: [url, whatsapp, mail, sms, rcs, total, date]
 *
 * Zoho Sheets API docs:
 * https://www.zoho.com/sheet/help/api/v2/
 */
async function appendToZohoSheet(rows) {
  const { ZOHO_ACCESS_TOKEN, ZOHO_WORKBOOK_ID, ZOHO_SHEET_ID, ZOHO_START_RANGE } = process.env;

  if (!ZOHO_ACCESS_TOKEN || ZOHO_ACCESS_TOKEN === 'your_zoho_access_token_here') {
    throw new Error('ZOHO_ACCESS_TOKEN is not configured in .env');
  }

  // Build the JSON array Zoho expects
  const jsonData = rows.map((r) => ({
    url:       r._id,
    whatsapp:  r.whatsapp,
    mail:      r.mail,
    sms:       r.sms,
    rcs:       r.rcs,
    total:     r.total,
    date:      r.date,
  }));

  const payload = new URLSearchParams();
  payload.append('method', 'worksheet.records.add');
  payload.append('sheet_id', ZOHO_SHEET_ID);
  payload.append('header_row', '10'); // row 10 is the header (D10), data starts at D11
  payload.append('json_data', JSON.stringify(jsonData));

  const response = await axios.post(
    `${ZOHO_API_BASE}/${ZOHO_WORKBOOK_ID}`,
    payload,
    {
      headers: {
        Authorization: `Zoho-oauthtoken ${ZOHO_ACCESS_TOKEN}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    }
  );

  return response.data;
}

module.exports = { appendToZohoSheet };
