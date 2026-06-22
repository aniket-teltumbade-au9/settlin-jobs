const { MongoClient } = require('mongodb');

/**
 * Builds the aggregation pipeline using yesterday's date range.
 */
function buildPipeline(gte, lte) {
  return [
    {
      $search: {
        index: 'conversations',
        compound: {
          filter: [
            {
              equals: {
                path: 'docs.collection',
                value: 'rawUnits',
              },
            },
            {
              range: {
                path: 'createdAt',
                gte,
                lte,
              },
            },
            {
              compound: {
                should: [
                  { equals: { path: 'mode', value: 'whatsapp' } },
                  { equals: { path: 'mode', value: 'mail' } },
                  { equals: { path: 'mode', value: 'sms' } },
                  { equals: { path: 'mode', value: 'rcs' } },
                ],
                minimumShouldMatch: 1,
              },
            },
          ],
          should: [
            { equals: { path: 'hook', value: 'seller.rawUnit.onboarding.r2e.yes' } },
            { equals: { path: 'hook', value: 'seller.rawUnit.onboarding.r2e.no' } },
            { equals: { path: 'hook', value: 'seller.rawUnit.onboarding.r2e.unknown.unavailable' } },
            { equals: { path: 'hook', value: 'seller.rawUnit.onboarding.r2e.unknown.available' } },
            { equals: { path: 'hook', value: 'seller.rawUnit.onboarding.r2e.unknown.unknown' } },
          ],
          minimumShouldMatch: 1,
        },
      },
    },
    { $unwind: '$rawUnits' },
    {
      $group: {
        _id: {
          $concat: ['https://bengaluru.portal.settlin.in/rawUnits/process/', '$rawUnits.id'],
        },
        whatsapp: { $sum: { $cond: [{ $eq: ['$mode', 'whatsapp'] }, 1, 0] } },
        mail:     { $sum: { $cond: [{ $eq: ['$mode', 'mail'] }, 1, 0] } },
        sms:      { $sum: { $cond: [{ $eq: ['$mode', 'sms'] }, 1, 0] } },
        rcs:      { $sum: { $cond: [{ $eq: ['$mode', 'rcs'] }, 1, 0] } },
        total:    { $sum: 1 },
        date: {
          $push: {
            $dateToString: { format: '%Y-%m-%d', date: '$createdAt' },
          },
        },
      },
    },
    { $unwind: '$date' },
    {
      $group: {
        _id: '$date',
        data: { $addToSet: '$$ROOT' },
      },
    },
    { $unwind: '$data' },
    { $replaceRoot: { newRoot: '$data' } },
  ];
}

/**
 * Runs the aggregation for yesterday and returns the results.
 */
async function fetchYesterdayData() {
  const now = new Date();

  // Yesterday 00:00:00 UTC
  const gte = new Date(now);
  gte.setUTCDate(gte.getUTCDate() - 1);
  gte.setUTCHours(0, 0, 0, 0);

  // Yesterday 23:59:59 UTC
  const lte = new Date(gte);
  lte.setUTCHours(23, 59, 59, 999);

  const client = await MongoClient.connect(process.env.MONGO_URI);
  try {
    const coll = client.db('settlin').collection('conversations');
    const cursor = coll.aggregate(buildPipeline(gte, lte));
    const result = await cursor.toArray();
    return { result, date: gte.toISOString().split('T')[0] };
  } finally {
    await client.close();
  }
}

module.exports = { fetchYesterdayData };
