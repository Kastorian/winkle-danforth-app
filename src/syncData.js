import { initializeApp } from "firebase/app";
import { getFirestore, doc, setDoc } from "firebase/firestore";
import fs from "fs";
import path from "path";

const firebaseConfig = {
  apiKey: "AIzaSyDMl_7gr9MQBdX0ZnjocuG99nl82Xt0qtI",
  authDomain: "danforth-index.firebaseapp.com",
  projectId: "danforth-index",
  storageBucket: "danforth-index.firebasestorage.app",
  messagingSenderId: "579175822978",
  appId: "1:579175822978:web:e0eef284bb59d8ad48669b",
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const jsonDir = "D:\\Development\\Winkle Danforth JSON";
const APP_DB_ID = "danforth-greek-eats-v1";
const BASE_PATH = `artifacts/${APP_DB_ID}/public/data`;

function stripComments(str) {
  return str.replace(/\/\*[\s\S]*?\*\//g, "");
}

function menuItemId(item) {
  return `${item.restaurant}_${item.category}_${item.name}`.toLowerCase().replace(/[^a-z0-9_-]/g, "_");
}

// Normalize the nested Christina's-style format into the standard flat format.
// Detects: { restaurant: {}, menu: { dinner, brunch_and_lunch, kids_menu, sides, beverages } }
function normalizeNestedFormat(content) {
  const r = content.restaurant;
  const restaurantId = r.name.toLowerCase().replace(/[^a-z0-9\s]/g, "").trim().split(/\s+/)[0];
  const sourceUrl = r.sourceUrl || r.website || "";

  const restaurants = [{ id: restaurantId, name: r.name, address: r.address, phone: r.phone, sourceUrl }];
  const menuItems = [];

  const addItems = (items, category) => {
    for (const item of items) {
      if (item.name && item.price != null) {
        menuItems.push({ restaurant: restaurantId, category, name: item.name, price: item.price, itemSourceUrl: sourceUrl });
      }
    }
  };

  const menu = content.menu;
  for (const section of (menu.dinner || []))           addItems(section.items, `${section.category} (In-House)`);
  for (const section of (menu.brunch_and_lunch || [])) addItems(section.items, `${section.category} (In-House)`);
  if (menu.kids_menu) addItems(menu.kids_menu,  "Kids Menu (In-House)");
  if (menu.sides)     addItems(menu.sides,      "Sides (In-House)");
  if (menu.beverages) addItems(menu.beverages,  "Beverages (In-House)");

  return { restaurants, menuItems };
}

async function importData() {
  const files = fs.readdirSync(jsonDir).filter(f => f.endsWith(".json"));

  for (const file of files) {
    console.log(`Processing ${file}...`);
    const raw = fs.readFileSync(path.join(jsonDir, file), "utf8").trim();
    if (!raw) {
      console.log(`  Skipping ${file} (empty)`);
      continue;
    }
    let content = JSON.parse(stripComments(raw));

    // Normalize alternative nested format
    if (content.restaurant && content.menu && !content.restaurants) {
      content = normalizeNestedFormat(content);
    }

    if (content.restaurants) {
      for (const res of content.restaurants) {
        await setDoc(doc(db, `${BASE_PATH}/restaurants`, res.id), res, { merge: true });
        console.log(`  Restaurant: ${res.id}`);
      }
    }

    if (content.menuItems) {
      for (const item of content.menuItems) {
        const docId = menuItemId(item);
        await setDoc(doc(db, `${BASE_PATH}/menuItems`, docId), item, { merge: true });
        console.log(`  Menu item: ${docId}`);
      }
    }
  }
  console.log("All data synced to Firebase!");
}

importData().catch(console.error);
