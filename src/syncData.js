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
  return `${item.restaurant}_${item.name}`.toLowerCase().replace(/[^a-z0-9_-]/g, "_");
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
    const content = JSON.parse(stripComments(raw));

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
