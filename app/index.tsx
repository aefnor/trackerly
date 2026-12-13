import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import SignInScreen from "./signin";
import api from "@/axios/api";
import { isAxiosError } from "axios";
import { useNavigation } from "@react-navigation/native";
import { ActivityIndicator, Platform, View } from "react-native";
import { mobileColors } from "@/constants/mobileTheme";

export default function Index() {
  const navigation = useNavigation<any>();
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    const checkAuth = async () => {
      try {
        const userToken = await AsyncStorage.getItem("token");
        if (controller.signal.aborted) return;
        if (!userToken) {
          if (Platform.OS === "web") navigation.replace("signin");
          return;
        }
        await api.get("/session/", { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (Platform.OS === "web") navigation.replace("landing");
        else navigation.reset({ index: 0, routes: [{ name: "landing" }] });
      } catch (err) {
        if (isAxiosError(err) && err.response?.status === 401) {
          await AsyncStorage.removeItem("token");
          if (Platform.OS === "web" && !controller.signal.aborted) navigation.replace("signin");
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
  return <SignInScreen />;
}
