import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs, deleteDoc, doc } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyDMl_7gr9MQBdX0ZnjocuG99nl82Xt0qtI",
  projectId: "danforth-index",
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const BASE_PATH = "artifacts/danforth-greek-eats-v1/public/data";

const snap = await getDocs(collection(db, `${BASE_PATH}/menuItems`));

// Auto-generated Firestore IDs are 20 random alphanumeric chars with no underscores.
// Our IDs always follow restaurant_category_name format and contain underscores.
const toDelete = snap.docs.filter(d => !d.id.includes("_"));

if (toDelete.length === 0) {
  console.log("No auto-generated seed docs found.");
} else {
  console.log(`Deleting ${toDelete.length} seed docs:`);
  for (const d of toDelete) {
    const data = d.data();
    console.log(`  ${d.id}  (${data.restaurant} / ${data.name})`);
    await deleteDoc(doc(db, `${BASE_PATH}/menuItems`, d.id));
  }
  console.log("Done.");
}
