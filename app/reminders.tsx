import { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { ActivityIndicator, AppState, Linking, Platform, ScrollView, Text, View } from "react-native";
import api from "@/axios/api";
import { DiaryButton, DiaryField, diaryStyles as styles, requestMessage } from "@/components/DiaryControls";
import MainPageButton from "@/components/MainPageButton";
import { parseReminderTime, reminderDays, reminderKinds, type Reminder, type ReminderDelivery, type ReminderKind } from "@/services/reminderSchedule";
import { getReminderDelivery, readReminders, restoreReminders, saveReminders, sendTestReminder } from "@/services/reminders";

export default function Reminders() {
  if (Platform.OS === "web") {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <MainPageButton />
        <Text accessibilityRole="header" style={styles.title}>Reminders</Text>
        <View style={styles.panel}>
          <Text style={styles.muted}>Open Reminders in Trackerly on your phone to schedule alerts for that device.</Text>
        </View>
      </ScrollView>
    );
  }
  return <PhoneReminders />;
}

function PhoneReminders() {
  const [account, setAccount] = useState<number>();
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [edit, setEdit] = useState<Reminder>();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [allowed, setAllowed] = useState<boolean>();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [delivery, setDelivery] = useState<ReminderDelivery>();

  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    let owner: number | undefined;
    setLoading(true);
    setError("");
    const refreshDelivery = async (id: number) => {
      const permission = await restoreReminders(id);
      const status = await getReminderDelivery(id);
      if (!controller.signal.aborted) {
        setAllowed(permission);
        setDelivery(status);
      }
    };
    api.get<{ id: number }>("/session/", { signal: controller.signal }).then(async ({ data }) => {
      if (controller.signal.aborted) return;
      owner = data.id;
      setAccount(owner);
      const saved = await readReminders(owner);
      if (controller.signal.aborted) return;
      setReminders(saved);
      await refreshDelivery(owner);
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(requestMessage(failure, "Couldn’t load your reminders."));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active" && owner !== undefined) {
        void refreshDelivery(owner).catch(() => {});
      }
    });
    return () => {
      controller.abort();
      subscription.remove();
    };
  }, []));

  async function save(next: Reminder[], success: string) {
    if (account === undefined) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await saveReminders(account, next);
      setReminders(next);
      setEdit(undefined);
      if (next.some((reminder) => reminder.enabled)) setAllowed(true);
      setMessage(success);
    } catch (failure) {
      const saved = await readReminders(account).catch(() => reminders);
      setReminders(saved);
      if (JSON.stringify(saved) === JSON.stringify(next)) {
        setEdit(undefined);
        setAllowed(false);
      }
      setError(failure instanceof Error ? failure.message : "Couldn’t save your reminder.");
    } finally {
      setDelivery(await getReminderDelivery(account).catch(() => undefined));
      setBusy(false);
    }
  }

  function saveEditor() {
    if (!edit) return;
    const time = parseReminderTime(edit.time);
    if (!time || !edit.days.length) {
      setError("Enter a time such as 18:30 and choose at least one day.");
      return;
    }
    const rule = { ...edit, time: `${String(time.hour).padStart(2, "0")}:${String(time.minute).padStart(2, "0")}` };
    const next = reminders.some(({ id }) => id === rule.id)
      ? reminders.map((current) => current.id === rule.id ? rule : current)
      : [...reminders, rule];
    void save(next, "Reminder saved.");
  }

  async function testNotification() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await sendTestReminder();
      setAllowed(true);
      setMessage("Test alert posted. Check your phone’s notifications if no banner appeared.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Couldn’t send a test notification.");
    } finally {
      if (account !== undefined) setDelivery(await getReminderDelivery(account).catch(() => undefined));
      setBusy(false);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <MainPageButton />
      <Text accessibilityRole="header" style={styles.title}>Reminders</Text>
      <Text style={styles.muted}>Alerts follow this phone’s local time.</Text>
      {loading ? <ActivityIndicator /> : account !== undefined && <>
        <View style={styles.actions}>
          <DiaryButton label="Add reminder" primary disabled={busy || !!edit} onPress={() => {
            setError("");
            setEdit({
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
              kind: "breakfast", time: reminderKinds.breakfast.time,
              days: reminderDays.map(({ id }) => id), enabled: true,
            });
          }} />
          <DiaryButton label="Send test alert" disabled={busy} onPress={() => void testNotification()} />
        </View>
        {delivery && (delivery.expected > 0 || delivery.notice) && <View style={styles.panel}>
          {delivery.expected > 0 && <Text style={styles.muted}>
            {delivery.pending} of {delivery.expected} alerts registered on this phone
          </Text>}
          {delivery.nextAt !== null && <Text style={styles.muted}>
            Next scheduled alert · {new Date(delivery.nextAt).toLocaleString(undefined, {
              weekday: "short", hour: "numeric", minute: "2-digit",
            })}
          </Text>}
          {delivery.notice ? <Text style={styles.muted}>{delivery.notice}</Text> : null}
        </View>}
        {(allowed === false || delivery?.notice) && <View style={styles.actions}>
          {allowed === false && <Text style={styles.muted}>Allow notifications on this phone to receive your alerts.</Text>}
          <DiaryButton label="Open phone settings" disabled={busy} onPress={() => {
            void Linking.openSettings().catch(() => setError("Open this app’s notification settings on your phone."));
          }} />
        </View>}
        {edit && (
          <View style={styles.panel}>
            <Text accessibilityRole="header" style={styles.heading}>
              {reminders.some(({ id }) => id === edit.id) ? "Edit reminder" : "New reminder"}
            </Text>
            <View style={styles.actions}>
              {(Object.keys(reminderKinds) as ReminderKind[]).map((kind) => (
                <DiaryButton key={kind} label={reminderKinds[kind].title} primary={edit.kind === kind}
                  selected={edit.kind === kind} disabled={busy} onPress={() => {
                    setEdit({ ...edit, kind, time: edit.time === reminderKinds[edit.kind].time ? reminderKinds[kind].time : edit.time });
                  }} />
              ))}
            </View>
            <DiaryField label="Time (24-hour HH:MM)" placeholder="18:30" value={edit.time} maxLength={5}
              autoCorrect={false} editable={!busy} onChangeText={(time) => setEdit({ ...edit, time })} />
            <Text style={styles.heading}>Repeat on</Text>
            <View style={styles.actions}>
              {reminderDays.map(({ id, name }) => (
                <DiaryButton key={id} label={name} selected={edit.days.includes(id)} primary={edit.days.includes(id)}
                  disabled={busy} onPress={() => setEdit({
                    ...edit, days: edit.days.includes(id) ? edit.days.filter((day) => day !== id) : [...edit.days, id],
                  })} />
              ))}
            </View>
            <View style={styles.actions}>
              <DiaryButton label="Save reminder" primary disabled={busy} onPress={saveEditor} />
              <DiaryButton label="Cancel" disabled={busy} onPress={() => { setEdit(undefined); setError(""); }} />
            </View>
          </View>
        )}
        {!reminders.length && !edit && <Text style={styles.muted}>No reminders scheduled.</Text>}
        {reminders.map((reminder) => (
          <View key={reminder.id} style={styles.panel}>
            <Text style={styles.heading}>{reminderKinds[reminder.kind].title}</Text>
            <Text style={styles.muted}>
              {reminder.time} · {reminder.days.length === 7 ? "Every day" :
                reminderDays.filter(({ id }) => reminder.days.includes(id)).map(({ label }) => label).join(", ")}
              {!reminder.enabled ? " · Paused" : ""}
            </Text>
            <View style={styles.actions}>
              <DiaryButton label="Edit" disabled={busy || !!edit} onPress={() => { setEdit(reminder); setError(""); }} />
              <DiaryButton label={reminder.enabled ? "Pause" : "Resume"} disabled={busy || !!edit}
                onPress={() => void save(reminders.map((rule) => rule.id === reminder.id
                  ? { ...rule, enabled: !rule.enabled } : rule), reminder.enabled ? "Reminder paused." : "Reminder resumed.")} />
              <DiaryButton label="Remove" disabled={busy || !!edit}
                onPress={() => void save(reminders.filter(({ id }) => id !== reminder.id), "Reminder removed.")} />
            </View>
          </View>
        ))}
      </>}
      {busy && <ActivityIndicator />}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {message ? <Text accessibilityLiveRegion="polite" style={styles.muted}>{message}</Text> : null}
    </ScrollView>
  );
}
