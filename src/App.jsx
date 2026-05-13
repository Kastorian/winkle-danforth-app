import React, { useState, useMemo, useEffect, useCallback } from "react";
// Firebase SDK imports
import { initializeApp } from "firebase/app";
import { 
  getFirestore,
  collection,
  doc,
  setDoc,
  onSnapshot,
  updateDoc,
  addDoc,
  deleteDoc
} from "firebase/firestore";
import { 
  getAuth, 
  signInAnonymously, 
  onAuthStateChanged 
} from "firebase/auth";

// ============================================================
// 1. FIREBASE CONFIGURATION (Using your provided keys)
// ============================================================
const firebaseConfig = {
  apiKey: "AIzaSyDMl_7gr9MQBdX0ZnjocuG99nl82Xt0qtI",
  authDomain: "danforth-index.firebaseapp.com",
  projectId: "danforth-index",
  storageBucket: "danforth-index.firebasestorage.app",
  messagingSenderId: "579175822978",
  appId: "1:579175822978:web:e0eef284bb59d8ad48669b",
  measurementId: "G-75HKCCBQXG"
};

// Initialize Firebase services
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Unique ID for this specific Danforth database version
const APP_DB_ID = 'danforth-greek-eats-v1';

// ============================================================
// INITIAL SEED DATA
// These will be uploaded to your Cloud Firestore automatically 
// if the database is empty when you first run the app.
// ============================================================
const INITIAL_RESTAURANTS = [
  { id: "pantheon", name: "Pantheon", address: "407 Danforth Ave", phone: "(416) 778-1929", note: "Est. 1997 · Fresh seafood focus" },
  { id: "mezes", name: "Mezes", address: "456 Danforth Ave", phone: "(416) 778-5150", note: "Family recipes · Great for sharing" },
  { id: "messini", name: "Messini Authentic Gyros", address: "445 Danforth Ave", phone: "(416) 778-4861", note: "Est. 2003 · Famous Greek Fries" },
  { id: "astoria", name: "Astoria Shish Kebob House", address: "390 Danforth Ave", phone: "(416) 463-2838", note: "Est. 1972 · Famous souvlaki" },
  { id: "squareboy", name: "Square Boy", address: "875 Danforth Ave", phone: "(416) 461-2571", note: "Est. 1964 · Cash only budget diner" },
];

const INITIAL_MENU = [
  { restaurant: "pantheon", category: "Appetizers", name: "Saganaki", price: 19.95 },
  { restaurant: "pantheon", category: "Appetizers", name: "Calamari", price: 28.95 },
  { restaurant: "mezes", category: "Dips", name: "Tzatziki", price: 12.00 },
  { restaurant: "mezes", category: "Main", name: "Pork Souvlaki Dinner", price: 24.00 },
  { restaurant: "messini", category: "Gyros", name: "Chicken Gyros Pita", price: 13.00 },
  { restaurant: "astoria", category: "Main", name: "Chicken Souvlaki Dinner", price: 36.99 },
];

const COLOR_MAP = {
  "pantheon": "#1a3a6b", 
  "mezes": "#7b2d26", 
  "messini": "#6b2a00", 
  "astoria": "#3b1a00", 
  "squareboy": "#4a1a00"
};

export default function App() {
  const [user, setUser] = useState(null);
  const [restaurants, setRestaurants] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRest, setSelectedRest] = useState("all");
  const [activeTab, setActiveTab] = useState("browser");
  const [statusLog, setStatusLog] = useState([]);
  const [showSources, setShowSources] = useState(false);
  const [editorRest, setEditorRest] = useState("all");
  const [editorSearch, setEditorSearch] = useState("");
  const [edits, setEdits] = useState({});
  const [savedIds, setSavedIds] = useState(new Set());

  const addStatusMessage = useCallback((message) => {
    const timestamp = new Date().toLocaleTimeString();
    // Keep log to a reasonable size
    setStatusLog(prevLog => [`[${timestamp}] ${message}`, ...prevLog.slice(0, 99)]);
  }, []);

  // 1. Authenticate with Firebase
  useEffect(() => {
    addStatusMessage("Attempting to connect to Firebase...");
    signInAnonymously(auth).catch(err => {
      console.error("Firebase Auth failed:", err);
      addStatusMessage(`Authentication Error: ${err.message}`);
    });
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setUser(user);
        addStatusMessage("Successfully authenticated anonymously.");
      } else {
        setUser(null);
        addStatusMessage("User is not signed in.");
      }
    });
    return () => unsubscribe();
  }, [addStatusMessage]);

  // 2. Sync with Cloud Firestore
  useEffect(() => {
    if (!user) return;

    addStatusMessage("User authenticated. Initializing data sync...");
    const restCol = collection(db, 'artifacts', APP_DB_ID, 'public', 'data', 'restaurants');
    const menuCol = collection(db, 'artifacts', APP_DB_ID, 'public', 'data', 'menuItems');

    // Sync Restaurants
    const unsubRest = onSnapshot(restCol, (snapshot) => {
      setRestaurants(snapshot.docs.map(d => ({ ...d.data(), id: d.id })));
    }, (err) => console.error("Firestore Sync Error (Restaurants):", err));

    // Sync Menu Items
    const unsubMenu = onSnapshot(menuCol, (snapshot) => {
      setMenuItems(snapshot.docs.map(d => ({ ...d.data(), id: d.id })));
      addStatusMessage(`Synced ${snapshot.docs.length} menu items.`);
    }, (err) => console.error("Firestore Sync Error (Menu):", err));

    return () => {
      addStatusMessage("Cleaning up data listeners.");
      unsubRest();
      unsubMenu();
    };
  }, [user, addStatusMessage]);

  // Comparison logic for Tracker
  const lookupResults = useMemo(() => {
    if (!searchQuery.trim() || activeTab !== "lookup") return { matches: [], mean: 0 };
    const q = searchQuery.toLowerCase();
    const matches = menuItems.filter(i => i.name.toLowerCase().includes(q));
    const prices = matches.filter(i => i.price).map(i => i.price);
    const mean = prices.length ? prices.reduce((a, b) => a + b, 0) / prices.length : 0;
    return { matches, mean };
  }, [searchQuery, menuItems, activeTab]);

  // Grouping logic for Browse
  const groupedItems = useMemo(() => {
    const groups = {};
    const filtered = menuItems.filter(item => {
      const restMatch = selectedRest === "all" || item.restaurant === selectedRest;
      const searchMatch = !searchQuery || item.name.toLowerCase().includes(searchQuery.toLowerCase());
      return restMatch && searchMatch;
    });

    filtered.forEach(item => {
      if (!groups[item.restaurant]) groups[item.restaurant] = {};
      if (!groups[item.restaurant][item.category]) groups[item.restaurant][item.category] = [];
      groups[item.restaurant][item.category].push(item);
    });
    return groups;
  }, [menuItems, selectedRest, searchQuery]);

  const editorItems = useMemo(() => {
    return menuItems
      .filter(item => {
        const restMatch = editorRest === "all" || item.restaurant === editorRest;
        const searchMatch = !editorSearch || item.name.toLowerCase().includes(editorSearch.toLowerCase());
        return restMatch && searchMatch;
      })
      .sort((a, b) =>
        a.restaurant.localeCompare(b.restaurant) ||
        a.category.localeCompare(b.category) ||
        a.name.localeCompare(b.name)
      );
  }, [menuItems, editorRest, editorSearch]);

  const saveItem = async (item) => {
    const changes = edits[item.id] || {};
    const price = parseFloat(changes.price ?? item.price);
    const itemSourceUrl = (changes.itemSourceUrl ?? item.itemSourceUrl ?? "").trim();
    if (isNaN(price)) return;
    const itemRef = doc(db, 'artifacts', APP_DB_ID, 'public', 'data', 'menuItems', item.id);
    await updateDoc(itemRef, { price, itemSourceUrl });
    setSavedIds(prev => new Set([...prev, item.id]));
    setTimeout(() => setSavedIds(prev => { const n = new Set(prev); n.delete(item.id); return n; }), 2000);
    setEdits(prev => { const n = { ...prev }; delete n[item.id]; return n; });
  };

  const deleteItem = async (item) => {
    if (!window.confirm(`Delete "${item.name}" from ${restaurants.find(r => r.id === item.restaurant)?.name || item.restaurant}?`)) return;
    await deleteDoc(doc(db, 'artifacts', APP_DB_ID, 'public', 'data', 'menuItems', item.id));
  };

  const addNewItem = async (e, restaurantId) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const newItem = {
      restaurant: restaurantId,
      category: formData.get('category'),
      name: formData.get('name'),
      price: parseFloat(formData.get('price')) || 0
    };
    await addDoc(collection(db, 'artifacts', APP_DB_ID, 'public', 'data', 'menuItems'), newItem);
    e.target.reset();
  };

  if (!user) {
    return (
      <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#0a0a1a', color: '#c9a227', fontFamily: 'serif', padding: 20 }}>
        <h2 style={{textAlign: 'center'}}>Connecting to Cloud Database...</h2>
        <div style={{
            background: 'rgba(0,0,0,0.5)',
            border: '1px solid #333',
            borderRadius: 8,
            padding: 20,
            marginTop: 40,
            textAlign: 'left',
            maxHeight: '50vh',
            overflowY: 'auto',
            fontFamily: 'monospace',
            fontSize: 12,
            color: '#999',
            width: '100%',
            maxWidth: '800px'
        }}>
            <h4 style={{ marginTop: 0, color: '#c9a227' }}>Connection Status Log</h4>
            {statusLog.length > 0 ? statusLog.map((msg, i) => <div key={i}>{msg}</div>) : <div>Initializing...</div>}
        </div>
      </div>
    );
  }

  return (
    <div style={{
      fontFamily: "'Georgia', serif",
      background: "linear-gradient(135deg, #0a0a1a 0%, #1a1a2e 100%)",
      minHeight: "100vh", color: "#e8d5b0",
    }}>
      {/* Header */}
      <header style={{
        background: "rgba(0,0,0,0.85)", borderBottom: "2px solid #c9a227",
        padding: "20px 32px", position: "sticky", top: 0, zIndex: 100, backdropFilter: "blur(12px)"
      }}>
        <div style={{ maxWidth: 1200, margin: "0 auto", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 20, color: "#c9a227", textTransform: "uppercase", letterSpacing: 2 }}>Danforth Greek Index</h1>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={() => setActiveTab("browser")} style={{ padding: "8px 16px", background: activeTab === "browser" ? "#c9a227" : "transparent", border: "1px solid #c9a227", color: activeTab === "browser" ? "#000" : "#c9a227", borderRadius: 4, cursor: "pointer", fontWeight: 'bold' }}>BROWSE</button>
            <button onClick={() => setActiveTab("lookup")} style={{ padding: "8px 16px", background: activeTab === "lookup" ? "#c9a227" : "transparent", border: "1px solid #c9a227", color: activeTab === "lookup" ? "#000" : "#c9a227", borderRadius: 4, cursor: "pointer", fontWeight: 'bold' }}>TRACKER</button>
            <button onClick={() => setActiveTab("editor")} style={{ padding: "8px 16px", background: activeTab === "editor" ? "#c9a227" : "transparent", border: "1px solid #c9a227", color: activeTab === "editor" ? "#000" : "#c9a227", borderRadius: 4, cursor: "pointer", fontWeight: 'bold' }}>EDITOR</button>
          </div>
        </div>
      </header>

      <main style={{ maxWidth: 1200, margin: "0 auto", padding: "32px 24px" }}>
        
        {/* Global Controls — hidden on editor tab */}
        {activeTab !== "editor" && (
          <div style={{ display: "flex", gap: 16, marginBottom: 32 }}>
            <input
              placeholder={activeTab === 'browser' ? "Filter list..." : "Search item (e.g. Calamari) to compare prices..."}
              value={searchQuery}
              onChange={e => { setSearchQuery(e.target.value); setShowSources(false); }}
              style={{ flex: 1, padding: "16px", background: "rgba(255,255,255,0.05)", border: "1px solid #333", borderRadius: 6, color: "#fff", fontSize: 16 }}
            />
            {activeTab === 'browser' && (
              <select value={selectedRest} onChange={e => setSelectedRest(e.target.value)} style={{ padding: "16px", background: "#000", color: "#fff", borderRadius: 6, border: "1px solid #333" }}>
                <option value="all">All Restaurants</option>
                {restaurants.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            )}
          </div>
        )}

        {activeTab === "editor" ? (
          <div>
            {/* Editor filters */}
            <div style={{ display: "flex", gap: 16, marginBottom: 24 }}>
              <select
                value={editorRest}
                onChange={e => setEditorRest(e.target.value)}
                style={{ padding: "12px 16px", background: "#000", color: "#fff", borderRadius: 6, border: "1px solid #333", minWidth: 200 }}
              >
                <option value="all">All Restaurants</option>
                {[...new Set(menuItems.map(i => i.restaurant))].sort().map(r => {
                  const rest = restaurants.find(res => res.id === r);
                  return <option key={r} value={r}>{rest?.name || r}</option>;
                })}
              </select>
              <input
                placeholder="Filter by item name..."
                value={editorSearch}
                onChange={e => setEditorSearch(e.target.value)}
                style={{ flex: 1, padding: "12px 16px", background: "rgba(255,255,255,0.05)", border: "1px solid #333", borderRadius: 6, color: "#fff", fontSize: 15 }}
              />
            </div>

            {/* Quick Add — only active when a single restaurant is selected */}
            <div style={{ background: editorRest === "all" ? "rgba(255,255,255,0.02)" : "rgba(201,162,39,0.08)", border: `1px solid ${editorRest === "all" ? "#2a2a2a" : "#c9a22755"}`, borderRadius: 8, padding: 16, marginBottom: 24, opacity: editorRest === "all" ? 0.4 : 1, transition: "opacity 0.2s" }}>
              <h3 style={{ margin: "0 0 12px", fontSize: 12, color: "#c9a227", textTransform: "uppercase", letterSpacing: 1 }}>
                Add New Item{editorRest !== "all" ? ` — ${restaurants.find(r => r.id === editorRest)?.name || editorRest}` : " — select a restaurant above"}
              </h3>
              <form onSubmit={e => addNewItem(e, editorRest)} style={{ display: "grid", gridTemplateColumns: "1fr 1fr 100px 80px", gap: 10 }}>
                <input name="category" placeholder="Category" disabled={editorRest === "all"} style={{ background: "#000", color: "#fff", padding: 10, borderRadius: 4, border: "1px solid #444" }} required />
                <input name="name" placeholder="Item Name" disabled={editorRest === "all"} style={{ background: "#000", color: "#fff", padding: 10, borderRadius: 4, border: "1px solid #444" }} required />
                <input name="price" type="number" step="0.01" placeholder="Price" disabled={editorRest === "all"} style={{ background: "#000", color: "#fff", padding: 10, borderRadius: 4, border: "1px solid #444" }} required />
                <button type="submit" disabled={editorRest === "all"} style={{ background: editorRest === "all" ? "#333" : "#c9a227", color: editorRest === "all" ? "#666" : "#000", fontWeight: "bold", border: "none", cursor: editorRest === "all" ? "default" : "pointer", borderRadius: 4 }}>ADD</button>
              </form>
            </div>

            {/* Item list */}
            <div style={{ fontSize: 11, color: "#888", marginBottom: 12, textTransform: "uppercase", letterSpacing: 1 }}>
              {editorItems.length} item{editorItems.length !== 1 ? "s" : ""}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {editorItems.map(item => {
                const localEdit = edits[item.id] || {};
                const isSaved = savedIds.has(item.id);
                const editedPrice = parseFloat(localEdit.price ?? item.price);
                const editedUrl = (localEdit.itemSourceUrl ?? item.itemSourceUrl ?? "").trim();
                const isDirty = editedPrice !== item.price || editedUrl !== (item.itemSourceUrl ?? "").trim();
                const restName = restaurants.find(r => r.id === item.restaurant)?.name || item.restaurant;
                return (
                  <div key={item.id} style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 100px 1fr 80px 40px",
                    gap: 10,
                    alignItems: "center",
                    padding: "10px 14px",
                    background: isSaved ? "rgba(76,175,80,0.08)" : "rgba(255,255,255,0.02)",
                    borderRadius: 6,
                    border: `1px solid ${isSaved ? "#4caf50" : isDirty ? "#c9a227" : "#222"}`,
                    transition: "border-color 0.2s"
                  }}>
                    <div>
                      <div style={{ fontWeight: "bold", fontSize: 14 }}>{item.name}</div>
                      <div style={{ fontSize: 11, opacity: 0.45, marginTop: 2 }}>{restName} · {item.category}</div>
                    </div>
                    <input
                      type="number"
                      step="0.01"
                      value={localEdit.price ?? item.price}
                      onChange={e => setEdits(prev => ({ ...prev, [item.id]: { ...prev[item.id], price: e.target.value } }))}
                      style={{ background: "#000", border: "1px solid #444", color: "#c9a227", padding: "6px 8px", borderRadius: 4, textAlign: "right", width: "100%" }}
                    />
                    <input
                      type="text"
                      value={localEdit.itemSourceUrl ?? (item.itemSourceUrl || "")}
                      onChange={e => setEdits(prev => ({ ...prev, [item.id]: { ...prev[item.id], itemSourceUrl: e.target.value } }))}
                      placeholder="https://..."
                      style={{ background: "#000", border: "1px solid #444", color: "#e8d5b0", padding: "6px 8px", borderRadius: 4, fontSize: 12, width: "100%" }}
                    />
                    <button
                      onClick={() => saveItem(item)}
                      disabled={!isDirty}
                      style={{
                        background: isSaved ? "#4caf50" : isDirty ? "#c9a227" : "#1a1a1a",
                        color: isSaved || isDirty ? "#000" : "#444",
                        border: "none",
                        padding: "8px 10px",
                        borderRadius: 4,
                        cursor: isDirty ? "pointer" : "default",
                        fontWeight: "bold",
                        fontSize: 11,
                        transition: "background 0.2s"
                      }}
                    >
                      {isSaved ? "SAVED ✓" : "SAVE"}
                    </button>
                    <button
                      onClick={() => deleteItem(item)}
                      title="Delete item"
                      style={{
                        background: "transparent",
                        color: "#663333",
                        border: "1px solid #442222",
                        padding: "8px",
                        borderRadius: 4,
                        cursor: "pointer",
                        fontSize: 14,
                        lineHeight: 1,
                        transition: "background 0.2s, color 0.2s"
                      }}
                      onMouseEnter={e => { e.target.style.background = "#7a1a1a"; e.target.style.color = "#fff"; }}
                      onMouseLeave={e => { e.target.style.background = "transparent"; e.target.style.color = "#663333"; }}
                    >
                      ✕
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ) : activeTab === "browser" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 40 }}>
            {Object.entries(groupedItems).map(([restId, cats]) => {
              const r = restaurants.find(res => res.id === restId);
              const color = COLOR_MAP[restId] || '#333';
              return (
                <div key={restId} style={{ border: `1px solid ${color}`, borderRadius: 12, overflow: "hidden" }}>
                  <div style={{ background: color, padding: "16px 24px" }}>
                    <h2 style={{ margin: 0, color: "#fff", fontSize: 20 }}>{r?.name}</h2>
                    <p style={{ margin: 0, fontSize: 12, opacity: 0.8 }}>{r?.address}</p>
                  </div>
                  <div style={{ padding: "24px", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 32 }}>
                    {Object.entries(cats).map(([cat, items]) => (
                      <div key={cat}>
                        <h4 style={{ color: "#c9a227", textTransform: "uppercase", fontSize: 11, borderBottom: "1px solid #333", paddingBottom: 8 }}>{cat}</h4>
                        {items.map(item => (
                          <div key={item.id} style={{ display: "flex", justifyContent: "space-between", marginTop: 12, fontSize: 14 }}>
                            <span>
                              {item.name}
                              {item.itemSourceUrl?.startsWith("http") && (
                                <a href={item.itemSourceUrl} target="_blank" rel="noopener noreferrer" title="View source" style={{ marginLeft: 6, fontSize: 10, color: "#c9a227", opacity: 0.5, textDecoration: "none" }}>↗</a>
                              )}
                            </span>
                            <span style={{ color: "#c9a227", fontWeight: "bold" }}>${item.price.toFixed(2)}</span>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div style={{ maxWidth: 800, margin: "0 auto" }}>
            {lookupResults.matches.length > 0 ? (
              <>
                <div
                  onClick={() => setShowSources(s => !s)}
                  style={{ background: "rgba(201,162,39,0.1)", padding: 32, borderRadius: 12, textAlign: "center", marginBottom: 32, cursor: "pointer", border: "1px solid rgba(201,162,39,0.3)", userSelect: "none" }}
                >
                  <div style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: 2, marginBottom: 8, opacity: 0.7 }}>Average Price across {lookupResults.matches.length} source{lookupResults.matches.length !== 1 ? "s" : ""}</div>
                  <div style={{ fontSize: 56, fontWeight: "bold", color: "#c9a227" }}>${lookupResults.mean.toFixed(2)}</div>
                  <div style={{ fontSize: 11, marginTop: 12, color: "#c9a227", opacity: 0.6, textTransform: "uppercase", letterSpacing: 1 }}>
                    {showSources ? "▲ hide sources" : "▼ show sources"}
                  </div>
                </div>
                {showSources && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 32 }}>
                    {lookupResults.matches.sort((a,b) => a.price - b.price).map(item => (
                      <div key={item.id} style={{ display: "flex", justifyContent: "space-between", padding: 18, background: "rgba(255,255,255,0.03)", borderLeft: `5px solid ${COLOR_MAP[item.restaurant] || '#333'}`, borderRadius: 4 }}>
                        <div>
                          <div style={{ fontWeight: "bold" }}>{item.name}</div>
                          <div style={{ fontSize: 12, opacity: 0.6 }}>
                            {restaurants.find(res => res.id === item.restaurant)?.name}
                            {item.itemSourceUrl?.startsWith("http") && (
                              <a href={item.itemSourceUrl} target="_blank" rel="noopener noreferrer" style={{ marginLeft: 8, color: "#c9a227", opacity: 0.7, textDecoration: "none", fontSize: 11 }}>↗ source</a>
                            )}
                          </div>
                        </div>
                        <div style={{ fontSize: 22, fontWeight: "bold", color: "#c9a227" }}>${item.price.toFixed(2)}</div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : <div style={{ textAlign: 'center', padding: 80, opacity: 0.4 }}>Type an item name above to compare across the Danforth.</div>}
          </div>
        )}
      </main>

      <footer style={{ marginTop: 80, padding: "40px 24px", borderTop: "1px solid #222" }}></footer>
    </div>
  );
}