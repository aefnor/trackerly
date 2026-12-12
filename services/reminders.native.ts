import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { planReminders, reminderPrefix, type Reminder, type ReminderDelivery } from "./reminderSchedule";

const reminderChannel = "trackerly-reminders";
const storageKey = (account: number) => `trackerly.reminders.v1.${account}`;
let nextOperation: Promise<unknown> = Promise.resolve();

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

function inOrder<T>(operation: () => Promise<T>): Promise<T> {
  const result = nextOperation.then(operation, operation);
  nextOperation = result;
  return result;
}

export async function readReminders(account: number): Promise<Reminder[]> {
  const saved = await AsyncStorage.getItem(storageKey(account));
  return saved ? JSON.parse(saved) : [];
}

async function androidChannel() {
  if (Platform.OS !== "android") return undefined;
  await Notifications.setNotificationChannelAsync(reminderChannel, {
    name: "Trackerly reminders",
    importance: Notifications.AndroidImportance.DEFAULT,
  });
  return reminderChannel;
}

async function hasPermission(ask: boolean) {
  const allowed = (status: Notifications.NotificationPermissionsStatus) =>
    status.granted || status.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
  const current = await Notifications.getPermissionsAsync();
  if (allowed(current)) return true;
  return ask && current.canAskAgain && allowed(await Notifications.requestPermissionsAsync());
}

type PlannedReminder = ReturnType<typeof planReminders>[number];

function triggerFor({ hour, minute, weekday }: PlannedReminder, channelId?: string): Notifications.SchedulableNotificationTriggerInput {
  return weekday === undefined
    ? { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId }
    : { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday, hour, minute, channelId };
}

async function reconcile(plan: PlannedReminder[], channelId?: string) {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const current = scheduled.filter(({ identifier }) => identifier.startsWith(reminderPrefix));
  const desired = new Set(plan.map(({ identifier }) => identifier));
  const retained = new Set(current.map(({ identifier }) => identifier));
  for (const { identifier } of current) {
    if (!desired.has(identifier)) await Notifications.cancelScheduledNotificationAsync(identifier);
  }
  for (const reminder of plan) {
    const { identifier, title, body } = reminder;
    if (retained.has(identifier)) continue;
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: { title, body, sound: "default" },
      trigger: triggerFor(reminder, channelId),
    });
  }
}

export function saveReminders(account: number, reminders: Reminder[]): Promise<void> {
  return inOrder(async () => {
    const channel = await androidChannel();
    const plan = planReminders(account, reminders);
    if (Platform.OS === "ios" && plan.length > 64) {
      throw new Error("This schedule exceeds the iPhone’s 64 pending alerts. Use daily reminders or select fewer days.");
    }
    const previous = await readReminders(account);
    const permitted = !plan.length || await hasPermission(true);
    if (!permitted) {
      // Revoked permission must not prevent turning off or editing saved reminders.
      await reconcile([]);
      await AsyncStorage.setItem(storageKey(account), JSON.stringify(reminders));
      throw new Error("Schedule saved. Enable Trackerly notifications in your phone settings to receive alerts.");
    }
    try {
      await reconcile(plan, channel);
      await AsyncStorage.setItem(storageKey(account), JSON.stringify(reminders));
    } catch (error) {
      await reconcile(planReminders(account, previous), channel).catch(() => {});
      throw error;
    }
  });
}

export function restoreReminders(account: number): Promise<boolean> {
  return inOrder(async () => {
    const reminders = await readReminders(account);
    const channelId = await androidChannel();
    const plan = planReminders(account, reminders);
    const permitted = await hasPermission(false);
    await reconcile(permitted ? plan : [], channelId);
    return permitted;
  });
}

export function clearScheduledReminders(): Promise<void> {
  return inOrder(() => reconcile([]));
}

export function sendTestReminder(): Promise<void> {
  return inOrder(async () => {
    const channelId = await androidChannel();
    if (!await hasPermission(true)) throw new Error("Enable Trackerly notifications in your phone settings first.");
    if (channelId && (await Notifications.getNotificationChannelAsync(channelId))?.importance === Notifications.AndroidImportance.NONE) {
      throw new Error("The Trackerly reminder channel is turned off in Android notification settings.");
    }
    await Notifications.scheduleNotificationAsync({
      content: {
        title: "Trackerly test reminder", body: "Your phone can show Trackerly alerts.",
        sound: "default",
      },
      trigger: channelId ? { channelId } : null,
    });
  });
}

export function getReminderDelivery(account: number): Promise<ReminderDelivery> {
  return inOrder(async () => {
    const channelId = await androidChannel();
    const plan = planReminders(account, await readReminders(account));
    const identifiers = new Set(
      (await Notifications.getAllScheduledNotificationsAsync()).map(({ identifier }) => identifier)
    );
    const registered = plan.filter(({ identifier }) => identifiers.has(identifier));
    const upcoming = await Promise.all(registered.map((reminder) =>
      Notifications.getNextTriggerDateAsync(triggerFor(reminder, channelId)).catch(() => null)
    ));
    const next = upcoming.filter((time): time is number => time !== null);
    const permission = await Notifications.getPermissionsAsync();
    let notice: string | undefined;
    if (permission.ios?.allowsAlert === false ||
      permission.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL) {
      notice = "iOS can deliver these alerts quietly. Enable Banners or Lock Screen in notification settings.";
    }
    if (channelId) {
      const channel = await Notifications.getNotificationChannelAsync(channelId);
      if (channel?.importance === Notifications.AndroidImportance.NONE) {
        notice = "The Trackerly reminder channel is turned off in Android notification settings.";
      } else if (channel && channel.importance < Notifications.AndroidImportance.DEFAULT) {
        notice = "This Android channel is set to deliver alerts quietly.";
      } else if (Number(Platform.Version) >= 31) {
        const exact = await Notifications.getExactAlarmPermissionsAsync().catch(() => null);
        if (exact && !exact.granted) notice = "Android may delay scheduled alerts without Alarms & reminders access.";
      }
    }
    return { pending: registered.length, expected: plan.length, nextAt: next.length ? Math.min(...next) : null, notice };
  });
}
