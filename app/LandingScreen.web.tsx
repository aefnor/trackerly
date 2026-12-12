import { useCallback, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";

import api from "@/axios/api";
import "@/components/food-dashboard.css";
import { dayBounds } from "@/types/diary";

type FoodEntry = {
  id: number;
  food_name: string;
  category?: string | null;
  calories?: number | null;
};

const links = [
  { icon: "calendar-outline", label: "Food diary", route: "agenda" },
  { icon: "stats-chart-outline", label: "Progress", route: "progress" },
  { icon: "list-outline", label: "Meal plans", route: "plans" },
  { icon: "notifications-outline", label: "Reminders", route: "reminders" },
  { icon: "barcode-outline", label: "Scan barcode", route: "ScanScreen" },
  { icon: "person-outline", label: "Profile", route: "profile" },
] as const;

const numberFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });

export default function LandingScreen() {
  const navigation = useNavigation<any>();
  const [entries, setEntries] = useState<FoodEntry[]>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useFocusEffect(
    useCallback(() => {
      const request = new AbortController();
      setLoadFailed(false);
      setEntries(undefined);

      api.get<FoodEntry[]>("/food-entries/", {
        params: dayBounds(new Date()),
        signal: request.signal,
      }).then(
        ({ data }) => {
          if (!request.signal.aborted) setEntries(data);
        },
        () => {
          if (!request.signal.aborted) setLoadFailed(true);
        }
      );

      return () => request.abort();
    }, [attempt])
  );

  const date = new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());
  const calories = entries?.reduce((total, entry) => total + (entry.calories ?? 0), 0);
  const addFood = () => navigation.navigate("agenda", { add: true });

  return (
    <div className="tracker-dashboard">
      <aside className="tracker-dashboard__rail">
        <div className="tracker-dashboard__brand">
          <span><Ionicons name="leaf-outline" size={21} color="#FFFFFF" /></span>
          Trackerly
        </div>
        <nav aria-label="Trackerly">
          <span className="tracker-dashboard__current" aria-current="page">
            <Ionicons name="grid-outline" size={19} color="#FFFFFF" /> Today
          </span>
          {links.map(({ icon, label, route }) => (
            <button key={route} type="button" onClick={() => navigation.navigate(route)}>
              <Ionicons name={icon} size={19} color="#FFFFFF" /> {label}
            </button>
          ))}
        </nav>
      </aside>

      <main className="tracker-dashboard__main">
        <header className="tracker-dashboard__header">
          <div>
            <p>{date}</p>
            <h1>Today</h1>
          </div>
          <button type="button" className="tracker-dashboard__primary" onClick={addFood}>
            <Ionicons name="add" size={21} /> Log food
          </button>
        </header>

        <dl className="tracker-dashboard__metrics">
          <div>
            <dt><Ionicons name="restaurant-outline" size={20} /> Entries logged</dt>
            <dd>{entries ? numberFormat.format(entries.length) : "—"}</dd>
          </div>
          <div>
            <dt><Ionicons name="flash-outline" size={20} /> Calories logged</dt>
            <dd>{calories === undefined ? "—" : numberFormat.format(calories)} <small>Cal</small></dd>
          </div>
        </dl>

        <section className="tracker-dashboard__journal" aria-labelledby="tracker-journal">
          <header>
            <h2 id="tracker-journal">Food journal</h2>
            <button type="button" onClick={() => navigation.navigate("agenda")}>
              View diary <Ionicons name="arrow-forward" size={16} />
            </button>
          </header>
          {loadFailed ? (
            <div className="tracker-dashboard__empty" role="status">
              <p>Couldn’t load today’s entries.</p>
              <button type="button" onClick={() => setAttempt((value) => value + 1)}>Try again</button>
            </div>
          ) : entries === undefined ? (
            <p className="tracker-dashboard__empty" role="status">Loading entries…</p>
          ) : entries.length === 0 ? (
            <div className="tracker-dashboard__empty">
              <span><Ionicons name="book-outline" size={24} /></span>
              <p>No food logged today</p>
              <button type="button" onClick={addFood}>Add your first entry</button>
            </div>
          ) : (
            <ul className="tracker-dashboard__entries">
              {entries.map((entry) => (
                <li key={entry.id}>
                  <Ionicons name="restaurant-outline" size={20} />
                  <div><strong>{entry.food_name}</strong>{entry.category && <small>{entry.category}</small>}</div>
                  {entry.calories != null && <span>{numberFormat.format(entry.calories)} Cal</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
