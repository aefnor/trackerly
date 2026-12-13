import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";

const items = [
  { route: "landing", label: "Today", icon: "grid-outline" },
  { route: "agenda", label: "Food diary", icon: "calendar-outline" },
  { route: "progress", label: "Progress", icon: "stats-chart-outline" },
  { route: "plans", label: "Meal plans", icon: "list-outline" },
  { route: "reminders", label: "Reminders", icon: "notifications-outline" },
  { route: "ScanScreen", label: "Scan barcode", icon: "barcode-outline" },
  { route: "profile", label: "Profile", icon: "person-outline" },
] as const;

export default function WebNavigation({ currentRoute }: {
  currentRoute: string;
}) {
  const navigation = useNavigation<any>();
  const activeRoute = currentRoute === "editprofile" ? "profile"
    : currentRoute === "food-entry" ? "agenda" : currentRoute;

  return (
    <aside className="tracker-web-navigation">
      <a href="/today" className="tracker-web-navigation__brand" onClick={(event) => {
        event.preventDefault(); navigation.navigate("landing");
      }}>
        <span><Ionicons name="leaf-outline" size={21} color="#FFFFFF" /></span>
        Trackerly
      </a>
      <nav aria-label="Main navigation">
        {items.map(({ route, label, icon }) => {
          const active = activeRoute === route;
          return (
            <a key={route} href={`/${route === "landing" ? "today" : route === "ScanScreen" ? "scan" : route}`}
              aria-current={active ? "page" : undefined}
              className={active ? "tracker-web-navigation__item is-active" : "tracker-web-navigation__item"}
              onClick={(event) => { event.preventDefault(); navigation.navigate(route); }}>
              <Ionicons name={icon} size={19} color={active ? "#DDF476" : "#FFFFFF"} />
              {label}
            </a>
          );
        })}
      </nav>
    </aside>
  );
}
