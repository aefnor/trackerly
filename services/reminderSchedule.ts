export const reminderKinds = {
  breakfast: { title: "Log breakfast", body: "Add what you had for breakfast to your food diary.", time: "08:00" },
  lunch: { title: "Log lunch", body: "Add what you had for lunch to your food diary.", time: "12:30" },
  dinner: { title: "Log dinner", body: "Add what you had for dinner to your food diary.", time: "18:30" },
  snack: { title: "Log snacks", body: "Add any snacks you had to your food diary.", time: "15:30" },
  diary: { title: "Check your food diary", body: "Log anything you missed today.", time: "20:00" },
  water: { title: "Log water", body: "Record the water you’ve had in Trackerly.", time: "14:00" },
  exercise: { title: "Log exercise", body: "Record any activity you did today.", time: "19:00" },
  weight: { title: "Log weight", body: "Record your weigh-in in Trackerly.", time: "07:30" },
} as const;

export const reminderDays = [
  { id: 2, label: "Mon", name: "Monday" },
  { id: 3, label: "Tue", name: "Tuesday" },
  { id: 4, label: "Wed", name: "Wednesday" },
  { id: 5, label: "Thu", name: "Thursday" },
  { id: 6, label: "Fri", name: "Friday" },
  { id: 7, label: "Sat", name: "Saturday" },
  { id: 1, label: "Sun", name: "Sunday" },
] as const;

export type ReminderKind = keyof typeof reminderKinds;
export type Reminder = {
  id: string;
  kind: ReminderKind;
  time: string;
  days: number[];
  enabled: boolean;
};

export type ReminderDelivery = {
  pending: number;
  expected: number;
  nextAt: number | null;
  notice?: string;
};

export const reminderPrefix = "trackerly-reminder:";

export function parseReminderTime(value: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour <= 23 && minute <= 59 ? { hour, minute } : null;
}

export function planReminders(account: number, reminders: Reminder[]) {
  return reminders.flatMap((reminder) => {
    const time = parseReminderTime(reminder.time);
    const days = reminderDays.filter(({ id }) => reminder.days.includes(id)).map(({ id }) => id);
    if (!reminder.enabled || !time || days.length === 0) return [];
    const weekdays = days.length === 7 ? [undefined] : days;
    const { title, body } = reminderKinds[reminder.kind];
    return weekdays.map((weekday) => ({
      identifier: `${reminderPrefix}${account}:${reminder.id}:${reminder.kind}:${time.hour}:${time.minute}:${weekday ?? "daily"}`,
      title,
      body,
      ...time,
      weekday,
    }));
  });
}
