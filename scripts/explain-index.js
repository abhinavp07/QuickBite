// Shows what the reviews { restaurantId: 1, createdAt: -1 } index does for
// access pattern 1: the 10 newest reviews for a restaurant.
// Requirement (NoSQL): "Collections, seed data, index" (the explain script).
//
//   npm run mongo:explain
//   RESTAURANT_ID=3 npm run mongo:explain
//
// Steps: drop the index if present, explain("executionStats") the query,
// create the index, explain again, then print both runs side by side.
// Leaves the index in place. Needs `npm run seed:mongo` first.

import { MongoClient } from 'mongodb';
import { mongoSettings } from '../backend/src/db/config.js';

const RESTAURANT_ID = Number(process.env.RESTAURANT_ID ?? 5);
const LIMIT = 10;

// Same keys and name as database/mongo/create-indexes.js.
const INDEX_KEYS = { restaurantId: 1, createdAt: -1 };
const INDEX_NAME = 'restaurantId_1_createdAt_-1';

// Access pattern 1: newest reviews for a restaurant.
const newestReviews = (reviews) =>
  reviews.find({ restaurantId: RESTAURANT_ID }).sort({ createdAt: -1 }).limit(LIMIT);

// Drops any index on reviews with exactly INDEX_KEYS, whatever its name.
async function dropIndexIfPresent(reviews) {
  const wanted = JSON.stringify(INDEX_KEYS);
  for (const ix of await reviews.indexes()) {
    if (JSON.stringify(ix.key) === wanted) {
      await reviews.dropIndex(ix.name);
      return true;
    }
  }
  return false;
}

// Flattens a plan tree into its stage names, top stage first.
function stageNames(node, out = []) {
  if (!node) return out;
  out.push(node.stage);
  stageNames(node.inputStage, out);
  for (const child of node.inputStages ?? []) stageNames(child, out);
  return out;
}

async function explainQuery(reviews) {
  const explain = await newestReviews(reviews).explain('executionStats');
  const winning = explain.queryPlanner.winningPlan;
  // The slot-based engine nests the plan under queryPlan; the classic engine doesn't.
  const stages = stageNames(winning.queryPlan ?? winning);
  const stats = explain.executionStats;
  const ids = (await newestReviews(reviews).project({ _id: 1 }).toArray()).map((d) => String(d._id));
  return {
    plan: stages.join(' → '),
    scan: stages.find((s) => /SCAN$/i.test(s)) ?? stages.at(-1),
    inMemorySort: stages.some((s) => s.toUpperCase() === 'SORT'),
    docsExamined: stats.totalDocsExamined,
    keysExamined: stats.totalKeysExamined,
    nReturned: stats.nReturned,
    millis: stats.executionTimeMillis,
    ids,
  };
}

function printRun(label, r) {
  console.log(`\n${label}`);
  console.log(`  Winning plan:          ${r.plan}`);
  console.log(`  Search method:         ${r.scan}`);
  console.log(`  In-memory SORT stage:  ${r.inMemorySort ? 'yes' : 'no'}`);
  console.log(`  totalDocsExamined:     ${r.docsExamined}`);
  console.log(`  totalKeysExamined:     ${r.keysExamined}`);
  console.log(`  nReturned:             ${r.nReturned}`);
}

async function main() {
  const { url, dbName } = mongoSettings();
  const client = new MongoClient(url);
  await client.connect();
  try {
    const reviews = client.db(dbName).collection('reviews');
    const total = await reviews.estimatedDocumentCount();
    if (total === 0) throw new Error('reviews is empty. Run npm run seed:mongo first.');
    const forRestaurant = await reviews.countDocuments({ restaurantId: RESTAURANT_ID });

    console.log(`Query: db.reviews.find({ restaurantId: ${RESTAURANT_ID} })`
      + `.sort({ createdAt: -1 }).limit(${LIMIT})`);
    console.log(`Collection: ${total} reviews, ${forRestaurant} for restaurant ${RESTAURANT_ID}`);

    const dropped = await dropIndexIfPresent(reviews);
    console.log(dropped ? `Dropped existing index ${JSON.stringify(INDEX_KEYS)}.` : 'Index not present.');
    const before = await explainQuery(reviews);
    printRun('Without index', before);

    await reviews.createIndex(INDEX_KEYS, { name: INDEX_NAME });
    console.log(`\nCreated index ${JSON.stringify(INDEX_KEYS)}.`);
    const after = await explainQuery(reviews);
    printRun('With index', after);

    const ratio = after.docsExamined > 0
      ? `${Math.round(before.docsExamined / after.docsExamined).toLocaleString()}x fewer`
      : 'n/a';
    console.log('\nComparison');
    console.table({
      'Winning plan': { 'Without index': before.plan, 'With index': after.plan },
      'Search method': { 'Without index': before.scan, 'With index': after.scan },
      'In-memory SORT stage': {
        'Without index': before.inMemorySort ? 'yes' : 'no',
        'With index': after.inMemorySort ? 'yes' : 'no',
      },
      'Documents examined': { 'Without index': before.docsExamined, 'With index': after.docsExamined },
      'Index keys examined': { 'Without index': before.keysExamined, 'With index': after.keysExamined },
      'Results returned': { 'Without index': before.nReturned, 'With index': after.nReturned },
      'Execution time (ms)': { 'Without index': before.millis, 'With index': after.millis },
    });
    console.log(`Documents examined: ${ratio} with the index.`);
    const same = before.ids.length === after.ids.length && before.ids.every((id, i) => id === after.ids[i]);
    console.log(`Same ${LIMIT} reviews returned in the same order: ${same ? 'yes' : 'no'}`);
  } finally {
    await client.close();
  }
}

try {
  await main();
} catch (err) {
  console.error(`mongo:explain failed: ${err.message}`);
  process.exitCode = 1;
}
