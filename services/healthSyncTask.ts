import * as BackgroundTask from "expo-background-task";
import * as TaskManager from "expo-task-manager";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { readAndUploadHealth } from "@/services/healthSync";

export const HEALTH_SYNC_TASK = "trackerly-health-sync";

TaskManager.defineTask(HEALTH_SYNC_TASK, async () => {
  const userId = await AsyncStorage.getItem("healthSyncEnabledUser");
  const token = await AsyncStorage.getItem("token");
  if (!userId || !token) return BackgroundTask.BackgroundTaskResult.Success;

  try {
    await readAndUploadHealth(7);
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});
