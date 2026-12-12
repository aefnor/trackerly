import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import SignInScreen from "./signin";
import api from "@/axios/api";
import LandingScreen from "./LandingScreen";
import { isAxiosError } from "axios";
import { useNavigation } from "@react-navigation/native";
import { ActivityIndicator, Platform, View } from "react-native";
import { mobileColors } from "@/constants/mobileTheme";

export default function Index() {
  const navigation = useNavigation<any>();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    const checkAuth = async () => {
      try {
        const userToken = await AsyncStorage.getItem("token");
        if (!userToken || controller.signal.aborted) return;
        await api.get("/session/", { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (Platform.OS === "web") setIsAuthenticated(true);
        else navigation.reset({ index: 0, routes: [{ name: "landing" }] });
      } catch (err) {
        if (isAxiosError(err) && err.response?.status === 401) {
          await AsyncStorage.removeItem("token");
        }
      } finally {
        if (!controller.signal.aborted) setCheckingSession(false);
      }
    };

    void checkAuth();
    return () => controller.abort();
  }, [navigation]);

  if (Platform.OS !== "web" && checkingSession) {
    return <View style={{ flex: 1, justifyContent: "center", backgroundColor: mobileColors.canvas }}>
      <ActivityIndicator color={mobileColors.forest} accessibilityLabel="Checking session" />
    </View>;
  }
  return <>{!isAuthenticated ? <SignInScreen /> : <LandingScreen />}</>;
}
