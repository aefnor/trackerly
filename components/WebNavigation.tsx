import { Ionicons } from "@expo/vector-icons";
import { Link } from "@react-navigation/native";
import type { ComponentType } from "react";

const RouteLink = Link as ComponentType<any>;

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
  const activeRoute = currentRoute === "editprofile" ? "profile"
    : currentRoute === "food-entry" ? "agenda" : currentRoute;

  return (
    <aside className="tracker-web-navigation">
      <RouteLink screen="landing" className="tracker-web-navigation__brand">
        <span><Ionicons name="leaf-outline" size={21} color="#FFFFFF" /></span>
        Trackerly
      </RouteLink>
      <nav aria-label="Main navigation">
        {items.map(({ route, label, icon }) => {
          const active = activeRoute === route;
          return (
            <RouteLink key={route} screen={route} aria-current={active ? "page" : undefined}
              className={active ? "tracker-web-navigation__item is-active" : "tracker-web-navigation__item"}
            >
              <Ionicons name={icon} size={19} color={active ? "#DDF476" : "#FFFFFF"} />
              {label}
            </RouteLink>
          );
        })}
      </nav>
    </aside>
  );
}
