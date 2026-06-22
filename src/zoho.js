const axios = require("axios");
const fs = require("fs");
const path = require("path");

const ENV_PATH = path.resolve(__dirname, "../.env");

// In-memory state
let accessToken = null;
let tokenExpiry = 0;
let accountsServer = null; // set from Zoho callback, e.g. https://accounts.zoho.com

const getAccountsUrl = () =>
  accountsServer ||
  process.env.ZOHO_ACCOUNTS_SERVER ||
  `https://accounts.${process.env.ZOHO_DOMAIN || "zoho.com"}/oauth/v2`;

const getSheetApi = () =>
  `https://sheet.${process.env.ZOHO_DOMAIN || "zoho.com"}/api/v2`;

/**
 * Generates the Zoho OAuth authorization URL.
 * User must visit this once to grant access.
 */
function getAuthUrl() {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: process.env.ZOHO_CLIENT_ID,
    scope: "ZohoSheet.dataAPI.UPDATE,ZohoSheet.dataAPI.READ",
    redirect_uri: process.env.ZOHO_REDIRECT_URI,
    access_type: "offline",
    prompt: "consent",
  });
  return `${getAccountsUrl()}/auth?${params.toString()}`;
}

/**
 * Exchanges an auth code for access + refresh tokens.
 * Persists the refresh token back into .env automatically.
 */
async function exchangeCodeForTokens(code, accountsServerUrl) {
  // Use the accounts-server Zoho sends in the callback — it's the authoritative endpoint
  if (accountsServerUrl) {
    accountsServer = `${accountsServerUrl}/oauth/v2`;
    persistEnvValue("ZOHO_ACCOUNTS_SERVER", accountsServer);
  }

  const res = await axios.post(`${getAccountsUrl()}/token`, null, {
    params: {
      code,
      client_id: process.env.ZOHO_CLIENT_ID,
      client_secret: process.env.ZOHO_CLIENT_SECRET,
      redirect_uri: process.env.ZOHO_REDIRECT_URI,
      grant_type: "authorization_code",
    },
  });

  const { access_token, refresh_token, expires_in } = res.data;
  if (!access_token)
    throw new Error(`Token exchange failed: ${JSON.stringify(res.data)}`);

  accessToken = access_token;
  tokenExpiry = Date.now() + (expires_in - 60) * 1000;

  // Persist refresh token to .env so it survives restarts
  if (refresh_token) {
    process.env.ZOHO_REFRESH_TOKEN = refresh_token;
    persistEnvValue("ZOHO_REFRESH_TOKEN", refresh_token);
  }

  return { access_token, refresh_token };
}

/**
 * Uses the refresh token to get a new access token.
 */
async function refreshAccessToken() {
  const refreshToken = process.env.ZOHO_REFRESH_TOKEN;
  if (!refreshToken)
    throw new Error(
      "No ZOHO_REFRESH_TOKEN set. Visit /zoho/auth to authorize first.",
    );

  const res = await axios.post(`${getAccountsUrl()}/token`, null, {
    params: {
      refresh_token: refreshToken,
      client_id: process.env.ZOHO_CLIENT_ID,
      client_secret: process.env.ZOHO_CLIENT_SECRET,
      grant_type: "refresh_token",
    },
  });

  const { access_token, expires_in } = res.data;
  if (!access_token)
    throw new Error(`Token refresh failed: ${JSON.stringify(res.data)}`);

  accessToken = access_token;
  tokenExpiry = Date.now() + (expires_in - 60) * 1000;

  return access_token;
}

/**
 * Returns a valid access token, refreshing if expired.
 */
async function getValidAccessToken() {
  if (accessToken && Date.now() < tokenExpiry) return accessToken;
  return refreshAccessToken();
}

/**
 * Writes a key=value pair into the .env file.
 */
function persistEnvValue(key, value) {
  try {
    let content = fs.readFileSync(ENV_PATH, "utf8");
    const regex = new RegExp(`^${key}=.*`, "m");
    if (regex.test(content)) {
      content = content.replace(regex, `${key}=${value}`);
    } else {
      content += `\n${key}=${value}`;
    }
    fs.writeFileSync(ENV_PATH, content);
  } catch (e) {
    console.warn(`Could not persist ${key} to .env:`, e.message);
  }
}

/**
 * Appends rows to the Zoho Sheet.
 * Each row: [date, url, whatsapp, mail, sms, rcs, total]
 */
async function appendToZohoSheet(rows) {
  const token = await getValidAccessToken();

  const jsonData = rows.map((r) => [
    r.date,
    r._id,
    r.whatsapp,
    r.mail,
    r.sms,
    r.rcs,
    r.total,
  ]);

  const payload = new URLSearchParams();
  payload.append("method", "worksheet.records.add");
  payload.append("sheet_id", process.env.ZOHO_SHEET_ID);
  payload.append("json_data", JSON.stringify(jsonData));

  const res = await axios.post(
    `${getSheetApi()}/${process.env.ZOHO_WORKBOOK_ID}`,
    payload,
    {
      headers: {
        Authorization: `Zoho-oauthtoken ${token}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
    },
  );

  return res.data;
}

module.exports = { getAuthUrl, exchangeCodeForTokens, appendToZohoSheet };
