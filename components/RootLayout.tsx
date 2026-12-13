import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createNavigationContainerRef, NavigationContainer, type LinkingOptions, type ParamListBase } from "@react-navigation/native";
import { useCallback, useEffect, useState } from "react";
import { Platform, StatusBar, StyleSheet, View } from "react-native";
import { SafeAreaProvider, initialWindowMetrics, useSafeAreaInsets } from "react-native-safe-area-context";
import MobileTabs from "@/components/MobileTabs";
import { mobileColors } from "@/constants/mobileTheme";
import SignInScreen from "@/app/signin";
import ProfileScreen from "@/screens/ProfileScreen";
import Signup from "@/app/signup";
import FoodEntryScreen from "@/screens/FoodEntryScreen";
import Index from "@/app/index";
import AgendaScreen from "@/app/agenda";
import EditProfile from "@/app/editprofile";
import ScanScreen from "@/screens/ScanScreen";
import LandingScreen from "@/app/LandingScreen";
import ProgressScreen from "@/app/progress";
import PlansScreen from "@/app/plans";
import RemindersScreen from "@/app/reminders";
import WebNavigation from "@/components/WebNavigation";
import "@/services/healthSyncTask";
import { initializeHealthAutoSync, observeHealthAppResume } from "@/services/healthSync";

export const navigationRef = createNavigationContainerRef<ParamListBase>();
const Stack = createNativeStackNavigator();

const webLinking: LinkingOptions<any> = {
  prefixes: [],
  config: {
    screens: {
      index: "",
      landing: "today",
      agenda: "agenda",
      progress: "progress",
      plans: "plans",
      reminders: "reminders",
      profile: "profile",
      editprofile: "editprofile",
      "food-entry": "food-entry",
      ScanScreen: "scan",
      signin: "signin",
      signup: "signup",
    },
  },
};

export function navigate(name: string, params?: object) {
  if (navigationRef.isReady()) {
    // @ts-ignore
    navigationRef.navigate(name, params);
  }
}

function Screens({ web, bottomInset = 0 }: { web: boolean; bottomInset?: number }) {
  return (
    <Stack.Navigator screenOptions={{
      headerShown: false,
      // Keep iOS status-bar text/icons dark even when native-stack applies
      // the device's automatic appearance to the active screen.
      statusBarStyle: web ? undefined : "dark",
      contentStyle: web ? undefined : { backgroundColor: mobileColors.canvas, paddingBottom: bottomInset },
    }}>
      <Stack.Screen name="index" component={Index} />
      <Stack.Screen name="profile" component={ProfileScreen} />
      <Stack.Screen name="signin" component={SignInScreen} />
      <Stack.Screen name="food-entry" component={FoodEntryScreen} />
      <Stack.Screen name="signup" component={Signup} />
      <Stack.Screen name="editprofile" component={EditProfile} />
      <Stack.Screen name="agenda" component={AgendaScreen} />
      <Stack.Screen name="ScanScreen" component={ScanScreen} />
      <Stack.Screen name="progress" component={ProgressScreen} />
      <Stack.Screen name="plans" component={PlansScreen} />
      <Stack.Screen name="reminders" component={RemindersScreen} />
      <Stack.Screen name="landing" component={web ? LandingScreen : MobileTabs}
        options={web ? undefined : { contentStyle: styles.canvas }} />
    </Stack.Navigator>
  );
}

function NativeFrame() {
  const { top, left, right, bottom } = useSafeAreaInsets();
  useEffect(() => {
    void initializeHealthAutoSync().catch(() => {});
    const subscription = observeHealthAppResume();
    return () => subscription.remove();
  }, []);
  return (
    <View style={[styles.frame, { paddingTop: top, paddingLeft: left, paddingRight: right }]}>
      <StatusBar barStyle="dark-content" />
      <Screens web={false} bottomInset={bottom} />
    </View>
  );
}

export default function RootLayout() {
  if (Platform.OS === "web") {
    return <WebLayout />;
  }

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics} style={styles.frame}>
      <NavigationContainer ref={navigationRef}><NativeFrame /></NavigationContainer>
    </SafeAreaProvider>
  );
}

function WebLayout() {
  const [currentRoute, setCurrentRoute] = useState("index");
  const updateCurrentRoute = useCallback(() => {
    setCurrentRoute(navigationRef.getCurrentRoute()?.name ?? "index");
  }, []);
  const publicRoute = currentRoute === "index" || currentRoute === "signin" || currentRoute === "signup";

  return (
    <NavigationContainer
      ref={navigationRef}
      linking={webLinking}
      onReady={updateCurrentRoute}
      onStateChange={updateCurrentRoute}
    >
      <div className={`tracker-web-shell${publicRoute ? " tracker-web-shell--public" : ""}`}>
        {!publicRoute && <WebNavigation currentRoute={currentRoute} />}
        <div className="tracker-web-content"><Screens web /></div>
      </div>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, backgroundColor: mobileColors.canvas },
  canvas: { backgroundColor: mobileColors.canvas },
});
