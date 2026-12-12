import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createNavigationContainerRef, NavigationContainer } from "@react-navigation/native";
import { Platform, StatusBar, StyleSheet, View } from "react-native";
import { SafeAreaProvider, initialWindowMetrics, useSafeAreaInsets } from "react-native-safe-area-context";
import MobileTabs from "@/components/MobileTabs";
import { mobileColors } from "@/constants/mobileTheme";
import SignInScreen from "./signin";
import ProfileScreen from "@/screens/ProfileScreen";
import Signup from "./signup";
import FoodEntryScreen from "@/screens/FoodEntryScreen";
import Index from "./index";
import AgendaScreen from "./agenda";
import EditProfile from "./editprofile";
import ScanScreen from "@/screens/ScanScreen";
import LandingScreen from "./LandingScreen";
import ProgressScreen from "./progress";
import PlansScreen from "./plans";
import RemindersScreen from "./reminders";

export const navigationRef = createNavigationContainerRef();
const Stack = createNativeStackNavigator();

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
  return (
    <View style={[styles.frame, { paddingTop: top, paddingLeft: left, paddingRight: right }]}>
      <StatusBar barStyle="dark-content" />
      <Screens web={false} bottomInset={bottom} />
    </View>
  );
}

export default function RootLayout() {
  if (Platform.OS === "web") {
    return <NavigationContainer ref={navigationRef}><Screens web /></NavigationContainer>;
  }

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics} style={styles.frame}>
      <NavigationContainer ref={navigationRef}><NativeFrame /></NavigationContainer>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, backgroundColor: mobileColors.canvas },
  canvas: { backgroundColor: mobileColors.canvas },
});
