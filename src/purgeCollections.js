import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs, deleteDoc, doc } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyDMl_7gr9MQBdX0ZnjocuG99nl82Xt0qtI",
  projectId: "danforth-index",
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const BASE_PATH = "artifacts/danforth-greek-eats-v1/public/data";

async function purge(colPath) {
  const snap = await getDocs(collection(db, colPath));
  await Promise.all(snap.docs.map(d => deleteDoc(doc(db, colPath, d.id))));
  console.log(`Deleted ${snap.size} docs from ${colPath}`);
}

await purge(`${BASE_PATH}/menuItems`);
await purge(`${BASE_PATH}/restaurants`);
console.log("Purge complete.");
