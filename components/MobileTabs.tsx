import { createBottomTabNavigator, type BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { Ionicons } from "@expo/vector-icons";
import { Fragment } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import TodayScreen from "@/app/LandingScreen";
import AgendaScreen from "@/app/agenda";
import ProgressScreen from "@/app/progress";
import PlansScreen from "@/app/plans";
import { mobileColors as colors } from "@/constants/mobileTheme";
import type { Meal } from "@/types/diary";

type MobileTabParams = {
  today: undefined;
  agenda: { add?: boolean; meal?: Meal; day?: string } | undefined;
  progress: undefined;
  plans: undefined;
};

const Tab = createBottomTabNavigator<MobileTabParams>();
const items = {
  today: { label: "Today", icon: "home-outline", active: "home" },
  agenda: { label: "Diary", icon: "book-outline", active: "book" },
  progress: { label: "Progress", icon: "stats-chart-outline", active: "stats-chart" },
  plans: { label: "Plans", icon: "calendar-outline", active: "calendar" },
} as const;

function MobileTabBar({ state, navigation, insets }: BottomTabBarProps) {
  return (
    <View accessibilityRole="tablist" style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {state.routes.map((route, index) => {
        const item = items[route.name as keyof MobileTabParams];
        const focused = state.index === index;
        return (
          <Fragment key={route.key}>
            {index === 2 && (
              <View style={styles.slot}>
                <Pressable accessibilityRole="button" accessibilityLabel="Add food"
                  onPress={() => navigation.navigate("agenda", { add: true })}
                  style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
                  <Ionicons name="add" size={28} color={colors.lime} />
                </Pressable>
              </View>
            )}
            <Pressable accessibilityRole="tab" accessibilityLabel={item.label}
              accessibilityState={{ selected: focused }} style={styles.item}
              onPress={() => {
                const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
              }}>
              <View style={[styles.icon, focused && styles.activeIcon]}>
                <Ionicons name={focused ? item.active : item.icon} size={20}
                  color={focused ? colors.forest : colors.muted} />
              </View>
              <Text numberOfLines={1} maxFontSizeMultiplier={1.35}
                style={[styles.label, focused && styles.activeLabel]}>{item.label}</Text>
            </Pressable>
          </Fragment>
        );
      })}
    </View>
  );
}

export default function MobileTabs() {
  return (
      <Tab.Navigator tabBar={MobileTabBar} screenOptions={{ headerShown: false, sceneStyle: styles.scene }}>
        <Tab.Screen name="today" component={TodayScreen} />
        <Tab.Screen name="agenda" component={AgendaScreen} />
        <Tab.Screen name="progress" component={ProgressScreen} />
        <Tab.Screen name="plans" component={PlansScreen} />
      </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  scene: { backgroundColor: colors.canvas },
  bar: {
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line,
    backgroundColor: colors.surface, flexDirection: "row", paddingTop: 6, paddingHorizontal: 8,
  },
  slot: { flex: 1, alignItems: "center", minWidth: 0 },
  item: { flex: 1, minWidth: 0, minHeight: 50, alignItems: "center", justifyContent: "center", gap: 3 },
  icon: { minWidth: 43, height: 27, alignItems: "center", justifyContent: "center", borderRadius: 14 },
  activeIcon: { backgroundColor: colors.sage },
  label: { fontSize: 11, color: colors.muted, fontWeight: "600" },
  activeLabel: { color: colors.forest, fontWeight: "800" },
  add: {
    width: 48, height: 48, marginTop: 1, borderRadius: 18, alignItems: "center",
    justifyContent: "center", backgroundColor: colors.forest,
  },
  pressed: { opacity: 0.75 },
});
