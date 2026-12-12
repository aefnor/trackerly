import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import api from "@/axios/api";
import { DiaryButton, DiaryField, diaryStyles as styles, requestMessage } from "./DiaryControls";
import { MILLILITERS_PER_FLUID_OUNCE, millilitersToFluidOunces } from "@/utils/usUnits";

type Activity = { id: number; kind: "water" | "exercise"; label: string; amount: number };
const amountFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });

export default function DailyActivity({ day }: { day: string }) {
  const [entries, setEntries] = useState<Activity[]>([]);
  const [revision, setRevision] = useState(0);
  const [name, setName] = useState("");
  const [minutes, setMinutes] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [removeId, setRemoveId] = useState<number>();

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    api.get<Activity[]>("/diary-activity/", { params: { day }, signal: controller.signal })
      .then(({ data }) => setEntries(data))
      .catch((failure) => {
        if (!controller.signal.aborted) setError(requestMessage(failure, "Couldn’t load activity."));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [day, revision]);

  async function mutate(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await action();
      setRevision((value) => value + 1);
    } catch (failure) {
      setError(requestMessage(failure, "Couldn’t update activity."));
    } finally {
      setBusy(false);
    }
  }

  function logExercise() {
    const duration = Number(minutes);
    if (!name.trim() || !Number.isFinite(duration) || duration <= 0) {
      setError("Enter the exercise and its duration in minutes.");
      return;
    }
    void mutate(async () => {
      await api.post("/diary-activity/", { day, kind: "exercise", label: name.trim(), amount: duration });
      setName("");
      setMinutes("");
    });
  }

  const water = entries.filter((entry) => entry.kind === "water")
    .reduce((sum, entry) => sum + entry.amount, 0);
  const exercise = entries.filter((entry) => entry.kind === "exercise")
    .reduce((sum, entry) => sum + entry.amount, 0);
  const disabled = loading || busy;

  return (
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={styles.heading}>Water and exercise</Text>
      {loading ? <ActivityIndicator /> : <Text style={styles.muted}>
        {amountFormat.format(millilitersToFluidOunces(water))} fl oz water · {amountFormat.format(exercise)} min exercise
      </Text>}
      <View style={styles.actions}>
        {[8, 16].map((amount) => (
          <DiaryButton key={amount} label={`Add ${amount} fl oz water`} disabled={disabled} onPress={() => void mutate(
            () => api.post("/diary-activity/", { day, kind: "water", label: "Water", amount: amount * MILLILITERS_PER_FLUID_OUNCE })
          )} />
        ))}
      </View>
      <DiaryField label="Exercise name" value={name} onChangeText={setName} maxLength={100} editable={!disabled} />
      <DiaryField label="Duration (min)" value={minutes} onChangeText={setMinutes} keyboardType="decimal-pad" editable={!disabled} />
      <DiaryButton label="Log exercise" disabled={disabled} onPress={logExercise} />
      {!loading && entries.map((entry) => (
        <View key={entry.id} style={styles.actions}>
          <Text style={styles.muted}>{entry.label} · {amountFormat.format(entry.kind === "water" ? millilitersToFluidOunces(entry.amount) : entry.amount)} {entry.kind === "water" ? "fl oz" : "min"}</Text>
          <DiaryButton label={removeId === entry.id ? "Confirm removal" : `Remove ${entry.label}`}
            disabled={disabled} onPress={() => {
              if (removeId === entry.id) {
                void mutate(() => api.delete(`/diary-activity/${entry.id}`));
                setRemoveId(undefined);
              } else {
                setRemoveId(entry.id);
              }
            }} />
        </View>
      ))}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
  );
}
