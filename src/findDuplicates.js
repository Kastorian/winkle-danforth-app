import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyDMl_7gr9MQBdX0ZnjocuG99nl82Xt0qtI",
  projectId: "danforth-index",
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const BASE_PATH = "artifacts/danforth-greek-eats-v1/public/data";

const snap = await getDocs(collection(db, `${BASE_PATH}/menuItems`));

// Group by restaurant + name (case-insensitive) to find same item across categories
const byRestaurantName = {};
snap.forEach(d => {
  const data = d.data();
  const key = `${data.restaurant}__${data.name.toLowerCase().trim()}`;
  if (!byRestaurantName[key]) byRestaurantName[key] = [];
  byRestaurantName[key].push({ docId: d.id, category: data.category, price: data.price });
});

const duplicates = Object.entries(byRestaurantName).filter(([, docs]) => docs.length > 1);

if (duplicates.length === 0) {
  console.log("No duplicate restaurant+name combinations found.");
} else {
  console.log(`Found ${duplicates.length} items with multiple entries:\n`);
  for (const [key, docs] of duplicates.sort()) {
    const [restaurant, name] = key.split("__");
    console.log(`  ${restaurant} / "${name}"`);
    docs.forEach(d => console.log(`    [${d.category}] $${d.price}  →  ${d.docId}`));
  }
}

console.log(`\nTotal docs in DB: ${snap.size}`);
