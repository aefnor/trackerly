import type { Reminder, ReminderDelivery } from "./reminderSchedule";

// Browser builds do not schedule device notifications.
export async function readReminders(_account: number): Promise<Reminder[]> { return []; }
export async function saveReminders(_account: number, _reminders: Reminder[]): Promise<void> {}
export async function restoreReminders(_account: number): Promise<boolean> { return false; }
export async function clearScheduledReminders(): Promise<void> {}
export async function sendTestReminder(): Promise<void> {}
export async function getReminderDelivery(_account: number): Promise<ReminderDelivery> {
  return { pending: 0, expected: 0, nextAt: null };
}
