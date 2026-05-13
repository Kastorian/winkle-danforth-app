import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs } from "firebase/firestore";
import fs from "fs";
import path from "path";

const firebaseConfig = {
  apiKey: "AIzaSyDMl_7gr9MQBdX0ZnjocuG99nl82Xt0qtI",
  projectId: "danforth-index",
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const BASE_PATH = "artifacts/danforth-greek-eats-v1/public/data";
const jsonDir = "D:\\Development\\Winkle Danforth JSON";

function stripComments(str) {
  return str.replace(/\/\*[\s\S]*?\*\//g, "");
}

// Load all JSON data
const jsonRestaurants = {};
const jsonMenuItems = {};

const files = fs.readdirSync(jsonDir).filter(f => f.endsWith(".json"));
for (const file of files) {
  const raw = fs.readFileSync(path.join(jsonDir, file), "utf8").trim();
  if (!raw) continue;
  const content = JSON.parse(stripComments(raw));
  if (content.restaurants) {
    for (const r of content.restaurants) jsonRestaurants[r.id] = r;
  }
  if (content.menuItems) {
    for (const item of content.menuItems) {
      const key = `${item.restaurant}_${item.name}`;
      jsonMenuItems[key] = item;
    }
  }
}

// Load Firestore data
const [restSnap, menuSnap] = await Promise.all([
  getDocs(collection(db, `${BASE_PATH}/restaurants`)),
  getDocs(collection(db, `${BASE_PATH}/menuItems`)),
]);

const dbRestaurants = {};
restSnap.forEach(d => dbRestaurants[d.id] = d.data());

const dbMenuItems = {};
menuSnap.forEach(d => {
  const data = d.data();
  const key = `${data.restaurant}_${data.name}`;
  dbMenuItems[key] = { ...data, docId: d.id };
});

// --- Audit restaurants ---
const allRestIds = new Set([...Object.keys(jsonRestaurants), ...Object.keys(dbRestaurants)]);
console.log("\n=== RESTAURANTS ===");
let restIssues = 0;
for (const id of [...allRestIds].sort()) {
  const inJson = !!jsonRestaurants[id];
  const inDb = !!dbRestaurants[id];
  if (!inJson) { console.log(`  MISSING FROM JSON : ${id}`); restIssues++; }
  else if (!inDb)  { console.log(`  MISSING FROM DB   : ${id}`); restIssues++; }
  else {
    // Compare fields
    const j = jsonRestaurants[id];
    const d = dbRestaurants[id];
    const diffs = Object.keys(j).filter(k => j[k] !== d[k]);
    if (diffs.length) {
      console.log(`  MISMATCH (${id}): ${diffs.map(k => `${k}: JSON="${j[k]}" DB="${d[k]}"`).join(", ")}`);
      restIssues++;
    } else {
      console.log(`  OK : ${id}`);
    }
  }
}
if (restIssues === 0) console.log("  All restaurants match.");

// --- Audit menu items ---
const allItemKeys = new Set([...Object.keys(jsonMenuItems), ...Object.keys(dbMenuItems)]);
console.log(`\n=== MENU ITEMS (${allItemKeys.size} unique) ===`);

const missingFromDb = [];
const missingFromJson = [];
const priceMismatches = [];
const urlMismatches = [];

for (const key of allItemKeys) {
  const j = jsonMenuItems[key];
  const d = dbMenuItems[key];
  if (!d) { missingFromDb.push(key); continue; }
  if (!j) { missingFromJson.push(key); continue; }
  if (j.price !== d.price) priceMismatches.push({ key, jsonPrice: j.price, dbPrice: d.price });
  if ((j.itemSourceUrl || "") !== (d.itemSourceUrl || "")) urlMismatches.push({ key, jsonUrl: j.itemSourceUrl, dbUrl: d.itemSourceUrl });
}

if (missingFromDb.length) {
  console.log(`\n  IN JSON but missing from DB (${missingFromDb.length}):`);
  missingFromDb.forEach(k => console.log(`    ${k}`));
}
if (missingFromJson.length) {
  console.log(`\n  IN DB but missing from JSON (${missingFromJson.length}):`);
  missingFromJson.forEach(k => console.log(`    ${k}`));
}
if (priceMismatches.length) {
  console.log(`\n  PRICE MISMATCHES (${priceMismatches.length}):`);
  priceMismatches.forEach(m => console.log(`    ${m.key}: JSON=$${m.jsonPrice} DB=$${m.dbPrice}`));
}
if (urlMismatches.length) {
  console.log(`\n  URL MISMATCHES (${urlMismatches.length}):`);
  urlMismatches.forEach(m => console.log(`    ${m.key}`));
}

const totalIssues = missingFromDb.length + missingFromJson.length + priceMismatches.length + urlMismatches.length;
if (totalIssues === 0) console.log("  All menu items match.");
else console.log(`\n  Total item issues: ${totalIssues}`);
