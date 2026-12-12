import { useCallback, useEffect, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { ActivityIndicator, Text, View } from "react-native";
import api from "@/axios/api";
import { DiaryButton, diaryStyles as styles, requestMessage } from "./DiaryControls";

type Fast = { id: number; started_at: string; ended_at: string | null };

function elapsed(session: Fast, now: number) {
  const end = session.ended_at ? new Date(session.ended_at).getTime() : now;
  const minutes = Math.max(0, Math.floor((end - new Date(session.started_at).getTime()) / 60_000));
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

export default function FastingTimer() {
  const [sessions, setSessions] = useState<Fast[]>([]);
  const [now, setNow] = useState(Date.now);
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const active = sessions.find((session) => session.ended_at === null);

  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    api.get<Fast[]>("/fasting/", { signal: controller.signal }).then(({ data }) => {
      setSessions(data);
      setReady(true);
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(requestMessage(failure, "Couldn’t load fasting history."));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [revision]));

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, [active]);

  async function toggle() {
    setPending(true);
    setError("");
    try {
      if (active) await api.patch(`/fasting/${active.id}`);
      else await api.post("/fasting/");
      setNow(Date.now());
      setRevision((value) => value + 1);
    } catch (failure) {
      setError(requestMessage(failure, "Couldn’t update the fasting timer."));
    } finally {
      setPending(false);
    }
  }

  return (
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={styles.heading}>Fasting timer</Text>
      {loading ? <ActivityIndicator /> : ready && <>
        {active ? <Text style={styles.muted}>Elapsed · {elapsed(active, now)}</Text> : null}
        <DiaryButton label={active ? "End timer" : "Start timer"} disabled={pending} onPress={() => void toggle()} />
        {sessions.filter((session) => session.ended_at).slice(0, 5).map((session) => (
          <Text key={session.id} style={styles.muted}>
            {new Date(session.started_at).toLocaleDateString()} · {elapsed(session, now)}
          </Text>
        ))}
      </>}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
  );
}
