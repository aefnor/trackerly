import { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { ActivityIndicator, Platform, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import api from "@/axios/api";
import { DiaryButton, diaryStyles as styles } from "@/components/DiaryControls";
import {
  connectHealth,
  disconnectHealth,
  getHealthPlatform,
  healthSyncIsEnabledFor,
  readAndUploadHealth,
  requestAppleHealthPermissions,
  type HealthDailySummary,
  type HealthWorkout,
} from "@/services/healthSync";

type HealthSummaryResponse = HealthDailySummary[];

const healthStyles = StyleSheet.create({
  list: { gap: 12 },
  item: { paddingVertical: 8, borderTopWidth: 1, borderTopColor: "#dce5dc" },
  value: { marginTop: 2, color: "#21382a", fontSize: 14, fontWeight: "600" },
  workout: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: "#dce5dc" },
});

function friendlyError(error: unknown) {
  return error instanceof Error ? error.message : "Health sync couldn’t finish. Try again.";
}

function formatDay(day: string) {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" })
    .format(new Date(`${day}T12:00:00`));
}

function pounds(kilograms: number) {
  return `${(kilograms * 2.2046226218).toFixed(1)} lb`;
}

function workoutLabel(activityType: string) {
  return activityType.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (letter) => letter.toUpperCase());
}

function workoutDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
    .format(new Date(value));
}

export default function HealthSyncCard({ userId }: { userId: number }) {
  const platform = getHealthPlatform();
  const platformName = Platform.OS === "ios" ? "Apple Health" : "Health Connect";
  const [connected, setConnected] = useState(false);
  const [summaries, setSummaries] = useState<HealthDailySummary[]>([]);
  const [workouts, setWorkouts] = useState<HealthWorkout[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    const isEnabled = platform ? await healthSyncIsEnabledFor(userId) : false;
    setConnected(isEnabled);
    try {
      const { data } = await api.get<HealthSummaryResponse>("/health-sync/daily/", {
        params: platform ? { platform } : undefined,
      });
      setSummaries(data.slice(0, 7));
    } catch {
      setSummaries([]);
    }
    if (platform === "ios" && isEnabled) {
      try {
        const { data } = await api.get<HealthWorkout[]>("/health-sync/workouts/", {
          params: { platform, limit: 5 },
        });
        setWorkouts(data);
      } catch {
        setWorkouts([]);
      }
    } else {
      setWorkouts([]);
    }
  }, [platform, userId]);

  useFocusEffect(useCallback(() => {
    void refresh();
  }, [refresh]));

  async function connect() {
    if (!platform) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await connectHealth(userId);
      setConnected(true);
      await readAndUploadHealth(30);
      setNotice("Apple Health and completed workouts are syncing to your Trackerly account.");
      await refresh();
    } catch (failure) {
      if (await healthSyncIsEnabledFor(userId)) {
        setConnected(true);
        setError(`${friendlyError(failure)} You can retry the sync below.`);
      } else {
        setError(friendlyError(failure));
      }
    } finally {
      setBusy(false);
    }
  }

  async function syncNow() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await requestAppleHealthPermissions();
      await readAndUploadHealth(30);
      setNotice("Health data synced.");
      await refresh();
    } catch (failure) {
      setError(friendlyError(failure));
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    if (!platform) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await disconnectHealth(platform);
      setConnected(false);
      setSummaries([]);
      setNotice("Health sync is off. Imported summaries and workouts were deleted from Trackerly.");
    } catch (failure) {
      setError(friendlyError(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.panel}>
      <View style={styles.actions}>
        <Ionicons name="heart-outline" size={21} color="#2b553d" />
        <Text accessibilityRole="header" style={styles.heading}>Health data</Text>
      </View>
      {!platform ? (
        <Text style={styles.muted}>Connect to Apple Health or Health Connect from the Trackerly app on your phone.</Text>
      ) : (
        <>
          <Text style={styles.muted}>
            Sync daily totals and completed workouts to your Trackerly account. Workouts include activity type, duration, calories, and distance when available.
            You choose what {platformName} shares. Disconnecting stops syncing and deletes imported summaries from Trackerly;
            turn off Trackerly in {platformName} settings to revoke device access too.
          </Text>
          {connected ? (
            <View style={styles.actions}>
              <DiaryButton label={busy ? "Syncing…" : "Sync now"} primary disabled={busy} onPress={() => void syncNow()} />
              <DiaryButton label={busy ? "Please wait…" : "Disconnect and delete data"} disabled={busy}
                onPress={() => void disconnect()} />
            </View>
          ) : (
            <DiaryButton label={busy ? "Connecting…" : `Connect ${platformName}`} primary disabled={busy}
              onPress={() => void connect()} />
          )}
          {busy && <ActivityIndicator />}
          {notice ? <Text style={styles.muted}>{notice}</Text> : null}
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          {summaries.length > 0 && (
            <View style={healthStyles.list}>
              {summaries.map((item) => (
                <View key={item.day} style={healthStyles.item}>
                  <Text style={styles.muted}>{formatDay(item.day)}</Text>
                  {item.steps != null && <Text style={healthStyles.value}>{Math.round(item.steps).toLocaleString()} steps</Text>}
                  {item.active_energy_kcal != null && <Text style={healthStyles.value}>{Math.round(item.active_energy_kcal)} active Cal</Text>}
                  {item.exercise_minutes != null && <Text style={healthStyles.value}>{Math.round(item.exercise_minutes)} min exercise</Text>}
                  {item.weight_kg != null && <Text style={healthStyles.value}>{pounds(item.weight_kg)}</Text>}
                </View>
              ))}
            </View>
          )}
          {workouts.length > 0 && (
            <View style={healthStyles.list}>
              <Text style={styles.heading}>Recent workouts</Text>
              {workouts.map((workout) => (
                <View key={`${workout.platform}-${workout.workout_id}`} style={healthStyles.workout}>
                  <Text style={healthStyles.value}>{workoutLabel(workout.activity_type)}</Text>
                  <Text style={styles.muted}>{workoutDate(workout.start_at)}</Text>
                  <Text style={healthStyles.value}>
                    {Math.round(workout.duration_seconds / 60)} min
                    {workout.active_energy_kcal != null ? ` · ${Math.round(workout.active_energy_kcal)} Cal` : ""}
                    {workout.distance_m != null && workout.distance_m > 0
                      ? ` · ${(workout.distance_m / 1609.344).toFixed(2)} mi`
                      : ""}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </>
      )}
    </View>
  );
}
