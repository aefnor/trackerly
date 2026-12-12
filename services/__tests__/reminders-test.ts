import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { parseReminderTime, type Reminder } from "../reminderSchedule";
import { clearScheduledReminders, getReminderDelivery, restoreReminders, saveReminders } from "../reminders.native";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

jest.mock("expo-notifications", () => ({
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  getNotificationChannelAsync: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getAllScheduledNotificationsAsync: jest.fn(),
  getNextTriggerDateAsync: jest.fn(),
  getExactAlarmPermissionsAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  AndroidImportance: { NONE: 2, DEFAULT: 5, HIGH: 6 },
  IosAuthorizationStatus: { PROVISIONAL: 3 },
  SchedulableTriggerInputTypes: { DAILY: "daily", WEEKLY: "weekly" },
}));

const breakfast: Reminder = {
  id: "breakfast",
  kind: "breakfast",
  time: "08:15",
  days: [1, 2, 3, 4, 5, 6, 7],
  enabled: true,
};

const scheduled = new Map<string, Notifications.NotificationRequestInput>();
const scheduling = jest.mocked(Notifications.scheduleNotificationAsync);
const permissions = jest.mocked(Notifications.getPermissionsAsync);

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  scheduled.clear();
  permissions.mockResolvedValue({ granted: true } as Notifications.NotificationPermissionsStatus);
  scheduling.mockImplementation(async (request) => {
    const id = request.identifier!;
    scheduled.set(id, request);
    return id;
  });
  jest.mocked(Notifications.getAllScheduledNotificationsAsync).mockImplementation(async () =>
    [...scheduled.values()] as Notifications.NotificationRequest[]
  );
  jest.mocked(Notifications.cancelScheduledNotificationAsync).mockImplementation(async (id) => {
    scheduled.delete(id);
  });
});

afterEach(() => jest.restoreAllMocks());

it("rejects invalid times and schedules an everyday reminder as one repeating alert", async () => {
  expect(parseReminderTime("24:00")).toBeNull();
  expect(parseReminderTime("8:65")).toBeNull();
  await saveReminders(1, [breakfast]);
  expect(scheduling).toHaveBeenCalledTimes(1);
  expect([...scheduled.values()][0].trigger).toMatchObject({ type: "daily", hour: 8, minute: 15 });
  await restoreReminders(1);
  expect(scheduling).toHaveBeenCalledTimes(1);
});

it("replaces an edited rule with the selected weekdays and leaves unrelated notifications alone", async () => {
  scheduled.set("some-other-notification", { identifier: "some-other-notification", trigger: null, content: {} });
  await saveReminders(1, [breakfast]);
  await saveReminders(1, [{ ...breakfast, time: "09:45", days: [6, 2, 6] }]);
  expect([...scheduled.values()].filter(({ identifier }) => identifier !== "some-other-notification")
    .map(({ trigger }) => trigger)).toEqual([
    expect.objectContaining({ type: "weekly", weekday: 2, hour: 9, minute: 45 }),
    expect.objectContaining({ type: "weekly", weekday: 6, hour: 9, minute: 45 }),
  ]);
  await clearScheduledReminders();
  expect([...scheduled.keys()]).toEqual(["some-other-notification"]);
  await restoreReminders(2);
  expect(scheduled.size).toBe(1);
  await restoreReminders(1);
  expect(scheduled.size).toBe(3);
});

it("keeps a saved rule when permission is denied and can restore or pause it later", async () => {
  permissions.mockResolvedValue({ granted: false, canAskAgain: false } as Notifications.NotificationPermissionsStatus);
  await expect(saveReminders(1, [breakfast])).rejects.toThrow("Schedule saved");
  expect(scheduled.size).toBe(0);
  permissions.mockResolvedValue({ granted: true } as Notifications.NotificationPermissionsStatus);
  expect(await restoreReminders(1)).toBe(true);
  expect(scheduled.size).toBe(1);
  await saveReminders(1, [{ ...breakfast, enabled: false }]);
  expect(scheduled.size).toBe(0);
});

it("reports the next registered Android alert without creating duplicates", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  await saveReminders(1, [breakfast]);
  await restoreReminders(1);
  expect(scheduling).toHaveBeenCalledTimes(1);
  expect([...scheduled.values()][0].trigger).toMatchObject({ channelId: "trackerly-reminders" });
  expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledWith(
    "trackerly-reminders", expect.objectContaining({ importance: Notifications.AndroidImportance.DEFAULT })
  );
  const next = 2_000_000_000_000;
  jest.mocked(Notifications.getNextTriggerDateAsync).mockResolvedValue(next);
  expect(await getReminderDelivery(1)).toMatchObject({ expected: 1, pending: 1, nextAt: next });
});
