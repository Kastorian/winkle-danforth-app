import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyDMl_7gr9MQBdX0ZnjocuG99nl82Xt0qtI",
  projectId: "danforth-index",
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const BASE_PATH = "artifacts/danforth-greek-eats-v1/public/data";

const [restaurants, menuItems] = await Promise.all([
  getDocs(collection(db, `${BASE_PATH}/restaurants`)),
  getDocs(collection(db, `${BASE_PATH}/menuItems`)),
]);

console.log(`\nRestaurants (${restaurants.size}):`);
restaurants.forEach(d => console.log(`  ${d.id}`));

const byRestaurant = {};
menuItems.forEach(d => {
  const r = d.data().restaurant;
  byRestaurant[r] = (byRestaurant[r] || 0) + 1;
});

console.log(`\nMenu items (${menuItems.size}) by restaurant:`);
Object.entries(byRestaurant).sort().forEach(([r, count]) => console.log(`  ${r}: ${count}`));
