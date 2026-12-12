import axios from "axios";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

const nativeDevApiUrl =
  __DEV__ && Platform.OS !== "web"
    ? process.env.EXPO_PUBLIC_NATIVE_DEV_API_URL
    : undefined;

const api = axios.create({
  baseURL: nativeDevApiUrl ?? process.env.EXPO_PUBLIC_API_URL ?? "http://100.86.140.32:8000",
  // Food search may query more than one upstream nutrition catalog.
  timeout: 20000,
});

api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem("token");
  if (token) config.headers.set("Authorization", `Bearer ${token}`);
  return config;
});

export default api;
