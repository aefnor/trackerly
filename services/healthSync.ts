import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState, Platform } from "react-native";
import api from "@/axios/api";
import { localDateKey } from "@/types/diary";

const ENABLED_USER_KEY = "healthSyncEnabledUser";
const IOS_TYPES = [
  "HKQuantityTypeIdentifierStepCount",
  "HKQuantityTypeIdentifierActiveEnergyBurned",
  "HKQuantityTypeIdentifierAppleExerciseTime",
  "HKQuantityTypeIdentifierBodyMass",
  "HKWorkoutTypeIdentifier",
] as const;
const ANDROID_READ_PERMISSIONS = [
  { accessType: "read", recordType: "Steps" },
  { accessType: "read", recordType: "ActiveCaloriesBurned" },
  { accessType: "read", recordType: "ExerciseSession" },
  { accessType: "read", recordType: "Weight" },
] as const;

export type HealthDailySummary = {
  day: string;
  steps: number | null;
  active_energy_kcal: number | null;
  exercise_minutes: number | null;
  weight_kg: number | null;
  platform?: "ios" | "android";
  updated_at?: string;
};

export type HealthPlatform = "ios" | "android";
export type HealthWorkout = {
  workout_id: string;
  activity_type: string;
  start_at: string;
  end_at: string;
  duration_seconds: number;
  active_energy_kcal: number | null;
  distance_m: number | null;
  source_name: string | null;
  platform?: HealthPlatform;
  updated_at?: string;
};

let healthChangeSubscriptions: { remove: () => boolean }[] = [];
let settingUpHealthObservers: Promise<void> | undefined;
let healthSyncTimer: ReturnType<typeof setTimeout> | undefined;
let activeHealthSync: Promise<void> | undefined;
let syncAgainAfterCurrentRun = false;

export function getHealthPlatform(): HealthPlatform | null {
  return Platform.OS === "ios" || Platform.OS === "android" ? Platform.OS : null;
}

function getDateWindow(days: number) {
  const end = new Date();
  const start = new Date(end);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - Math.max(0, days - 1));
  return { start, end, startDay: localDateKey(start), endDay: localDateKey(end) };
}

function dateKey(value: Date | string) {
  return localDateKey(value instanceof Date ? value : new Date(value));
}

function upsertSummary(map: Map<string, HealthDailySummary>, day: string) {
  let summary = map.get(day);
  if (!summary) {
    summary = {
      day,
      steps: null,
      active_energy_kcal: null,
      exercise_minutes: null,
      weight_kg: null,
    };
    map.set(day, summary);
  }
  return summary;
}

async function readAppleHealth(days: number) {
  const health = await import("@kingstinct/react-native-healthkit");
  if (!(await health.isHealthDataAvailableAsync())) {
    throw new Error("Apple Health is not available on this device.");
  }

  const { start, end } = getDateWindow(days);
  const range = { filter: { date: { startDate: start, endDate: end } } };
  const [steps, activeEnergy, exercise, weights] = await Promise.all([
    health.queryStatisticsCollectionForQuantity(
      "HKQuantityTypeIdentifierStepCount", ["cumulativeSum"], start, { day: 1 },
      { ...range, unit: "count" },
    ),
    health.queryStatisticsCollectionForQuantity(
      "HKQuantityTypeIdentifierActiveEnergyBurned", ["cumulativeSum"], start, { day: 1 },
      { ...range, unit: "kcal" },
    ),
    health.queryStatisticsCollectionForQuantity(
      "HKQuantityTypeIdentifierAppleExerciseTime", ["cumulativeSum"], start, { day: 1 },
      { ...range, unit: "min" },
    ),
    health.queryStatisticsCollectionForQuantity(
      "HKQuantityTypeIdentifierBodyMass", ["mostRecent"], start, { day: 1 },
      { ...range, unit: "kg" },
    ),
  ]);

  const summaries = new Map<string, HealthDailySummary>();
  const apply = (
    rows: readonly { startDate?: Date; sumQuantity?: { quantity: number }; mostRecentQuantity?: { quantity: number } }[],
    field: "steps" | "active_energy_kcal" | "exercise_minutes" | "weight_kg",
    selectValue: (row: (typeof rows)[number]) => number | undefined,
  ) => {
    for (const row of rows) {
      if (!row.startDate) continue;
      const value = selectValue(row);
      if (value !== undefined && Number.isFinite(value)) {
        upsertSummary(summaries, dateKey(row.startDate))[field] = value;
      }
    }
  };
  apply(steps, "steps", (row) => row.sumQuantity?.quantity);
  apply(activeEnergy, "active_energy_kcal", (row) => row.sumQuantity?.quantity);
  apply(exercise, "exercise_minutes", (row) => row.sumQuantity?.quantity);
  apply(weights, "weight_kg", (row) => row.mostRecentQuantity?.quantity);
  return [...summaries.values()].sort((a, b) => a.day.localeCompare(b.day));
}

async function readAppleWorkouts(days: number): Promise<HealthWorkout[]> {
  const health = await import("@kingstinct/react-native-healthkit");
  const { start, end } = getDateWindow(days);
  const rows = await health.queryWorkoutSamples({
    filter: { date: { startDate: start, endDate: end } },
    limit: 500,
    ascending: false,
  });
  return rows.map((workout) => {
    const activityType = Object.entries(health.WorkoutActivityType)
      .find(([key, value]) => Number.isNaN(Number(key)) && value === workout.workoutActivityType)?.[0]
      ?? "other";
    return {
      workout_id: workout.uuid,
      activity_type: activityType,
      start_at: workout.startDate.toISOString(),
      end_at: workout.endDate.toISOString(),
      duration_seconds: workout.duration.quantity,
      active_energy_kcal: workout.totalEnergyBurned?.quantity ?? null,
      distance_m: workout.totalDistance?.quantity ?? null,
      source_name: workout.sourceRevision.source.name ?? null,
    };
  });
}

async function readAndroidHealth(days: number) {
  const health = await import("react-native-health-connect");
  if (!(await health.initialize())) {
    throw new Error("Health Connect is not available. Install or update it, then try again.");
  }

  const { start, end } = getDateWindow(days);
  const timeRangeFilter = {
    operator: "between" as const,
    startTime: start.toISOString(),
    endTime: end.toISOString(),
  };
  const timeRangeSlicer = { period: "DAYS" as const, length: 1 };
  const [steps, energy, exercise, weightPage] = await Promise.all([
    health.aggregateGroupByPeriod({ recordType: "Steps", timeRangeFilter, timeRangeSlicer }),
    health.aggregateGroupByPeriod({ recordType: "ActiveCaloriesBurned", timeRangeFilter, timeRangeSlicer }),
    health.aggregateGroupByPeriod({ recordType: "ExerciseSession", timeRangeFilter, timeRangeSlicer }),
    health.readRecords("Weight", { timeRangeFilter, ascendingOrder: false, pageSize: 1000 }),
  ]);

  const summaries = new Map<string, HealthDailySummary>();
  for (const row of steps) {
    const result = row.result as { COUNT_TOTAL?: number };
    if (result.COUNT_TOTAL !== undefined) upsertSummary(summaries, dateKey(row.startTime)).steps = result.COUNT_TOTAL;
  }
  for (const row of energy) {
    const result = row.result as { ACTIVE_CALORIES_TOTAL?: { inKilocalories: number } };
    const value = result.ACTIVE_CALORIES_TOTAL?.inKilocalories;
    if (value !== undefined) upsertSummary(summaries, dateKey(row.startTime)).active_energy_kcal = value;
  }
  for (const row of exercise) {
    const result = row.result as { EXERCISE_DURATION_TOTAL?: { inSeconds: number } };
    const value = result.EXERCISE_DURATION_TOTAL?.inSeconds;
    if (value !== undefined) upsertSummary(summaries, dateKey(row.startTime)).exercise_minutes = value / 60;
  }
  for (const record of weightPage.records) {
    const summary = upsertSummary(summaries, dateKey(record.time));
    if (summary.weight_kg === null) summary.weight_kg = record.weight.inKilograms;
  }
  return [...summaries.values()].sort((a, b) => a.day.localeCompare(b.day));
}

export async function readAndUploadHealth(days = 30) {
  const platform = getHealthPlatform();
  if (!platform) throw new Error("Health syncing is only available in the iOS and Android apps.");
  const summaries = platform === "ios"
    ? await readAppleHealth(days)
    : await readAndroidHealth(days);
  await api.put("/health-sync/daily/", { platform, summaries });
  if (platform === "ios") {
    const workouts = await readAppleWorkouts(days);
    await api.put("/health-sync/workouts/", { platform, workouts });
  }
  return summaries;
}

export async function connectHealth(userId: number) {
  if (Platform.OS === "ios") {
    const health = await import("@kingstinct/react-native-healthkit");
    if (!(await health.isHealthDataAvailableAsync())) {
      throw new Error("Apple Health is not available on this device.");
    }
    await requestAppleHealthPermissions();
    await health.configureBackgroundTypes([...IOS_TYPES], health.UpdateFrequency.hourly);
  } else if (Platform.OS === "android") {
    const health = await import("react-native-health-connect");
    if (!(await health.initialize())) {
      throw new Error("Health Connect is not available. Install or update it, then try again.");
    }
    const backgroundStatus = await health.getFeatureStatus(
      health.HealthConnectFeature.READ_HEALTH_DATA_IN_BACKGROUND,
    );
    const permissions: Parameters<typeof health.requestPermission>[0] = [...ANDROID_READ_PERMISSIONS];
    if (backgroundStatus === health.FeatureStatus.AVAILABLE) {
      permissions.push({ accessType: "read", recordType: "BackgroundAccessPermission" });
    }
    const granted = await health.requestPermission([
      ...permissions,
    ]);
    if (granted.length === 0) throw new Error("No Health Connect data permissions were granted.");
  } else {
    throw new Error("Connect Health from the Trackerly iOS or Android app.");
  }

  await AsyncStorage.setItem(ENABLED_USER_KEY, String(userId));
  await ensureHealthObservers();
  await ensureBackgroundHealthTask();
}

export async function requestAppleHealthPermissions() {
  if (Platform.OS !== "ios") return;
  const health = await import("@kingstinct/react-native-healthkit");
  await health.requestAuthorization({ toRead: IOS_TYPES });
}

export async function disconnectHealth(platform: HealthPlatform, deleteServerData = true) {
  stopHealthObservers();
  await AsyncStorage.removeItem(ENABLED_USER_KEY);
  if (activeHealthSync) await activeHealthSync.catch(() => {});
  const BackgroundTask = await import("expo-background-task");
  await BackgroundTask.unregisterTaskAsync("trackerly-health-sync").catch(() => {});
  if (platform === "ios") {
    const health = await import("@kingstinct/react-native-healthkit");
    await health.disableAllBackgroundDelivery().catch(() => {});
  }
  if (deleteServerData) await api.delete(`/health-sync/${platform}/`);
}

export async function healthSyncIsEnabledFor(userId: number) {
  return (await AsyncStorage.getItem(ENABLED_USER_KEY)) === String(userId);
}

export async function syncHealthIfEnabled() {
  if (Platform.OS === "web") return;
  if (activeHealthSync) {
    syncAgainAfterCurrentRun = true;
    return activeHealthSync;
  }

  const run = async () => {
    do {
      syncAgainAfterCurrentRun = false;
      const [token, localUserId] = await Promise.all([
        AsyncStorage.getItem("token"),
        AsyncStorage.getItem(ENABLED_USER_KEY),
      ]);
      if (!token || !localUserId) return;
      await readAndUploadHealth(30);
    } while (syncAgainAfterCurrentRun);
  };
  const sync = run();
  activeHealthSync = sync;
  try {
    await sync;
  } finally {
    if (activeHealthSync === sync) activeHealthSync = undefined;
  }
}

export async function pauseHealthSync() {
  const localUserId = await AsyncStorage.getItem(ENABLED_USER_KEY);
  if (!localUserId) return;
  await disconnectHealth(Platform.OS === "android" ? "android" : "ios", false);
}

export function observeHealthAppResume() {
  const appStateSubscription = AppState.addEventListener("change", (state) => {
    if (state === "active") {
      void ensureHealthObservers();
      void ensureBackgroundHealthTask().catch(() => {});
      void syncHealthIfEnabled().catch(() => {});
    }
  });
  void ensureHealthObservers();
  return {
    remove: () => {
      appStateSubscription.remove();
      stopHealthObservers();
    },
  };
}

export async function initializeHealthAutoSync() {
  if (Platform.OS === "web") return;
  await ensureHealthObservers();
  await ensureBackgroundHealthTask();
  await syncHealthIfEnabled();
}

async function ensureHealthObservers() {
  if (Platform.OS !== "ios" || healthChangeSubscriptions.length > 0) return;
  if (!settingUpHealthObservers) {
    settingUpHealthObservers = (async () => {
      if (!(await AsyncStorage.getItem(ENABLED_USER_KEY))) return;
      const health = await import("@kingstinct/react-native-healthkit");
      await health.configureBackgroundTypes([...IOS_TYPES], health.UpdateFrequency.hourly).catch(() => false);
      healthChangeSubscriptions = IOS_TYPES.map((typeIdentifier) =>
        health.subscribeToChanges(typeIdentifier, scheduleHealthSync),
      );
    })().finally(() => {
      settingUpHealthObservers = undefined;
    });
  }
  await settingUpHealthObservers;
}

async function ensureBackgroundHealthTask() {
  if (Platform.OS === "web") return;
  const [token, localUserId] = await Promise.all([
    AsyncStorage.getItem("token"),
    AsyncStorage.getItem(ENABLED_USER_KEY),
  ]);
  if (!token || !localUserId) return;
  const BackgroundTask = await import("expo-background-task");
  await BackgroundTask.registerTaskAsync("trackerly-health-sync", { minimumInterval: 360 });
}

function scheduleHealthSync() {
  if (healthSyncTimer) clearTimeout(healthSyncTimer);
  healthSyncTimer = setTimeout(() => {
    healthSyncTimer = undefined;
    void syncHealthIfEnabled().catch(() => {});
  }, 1500);
}

function stopHealthObservers() {
  if (healthSyncTimer) clearTimeout(healthSyncTimer);
  healthSyncTimer = undefined;
  healthChangeSubscriptions.forEach((subscription) => subscription.remove());
  healthChangeSubscriptions = [];
}
