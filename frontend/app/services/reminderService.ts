import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';

import { todayLocal } from '../utils/date';
import { planReminders, reminderId } from '../utils/reminderPlan';

/**
 * Workout reminders: notifications this phone schedules for itself, off until the user turns them
 * on. Nothing goes through a server, and no permission is asked before that tap.
 */
const HOUR_KEY = 'trainernearme.reminder_hour';
const OFFER_CLOSED_KEY = 'trainernearme.reminder_offer_closed';
const CHANNEL_ID = 'workout-reminders';

export const remindersSupported = Platform.OS !== 'web';
export const DEFAULT_REMINDER_HOUR = 18;

/** The hour reminders are on for, or null when they are off. */
export async function getReminderHour(): Promise<number | null> {
  const hour = Number(await AsyncStorage.getItem(HOUR_KEY));
  return Number.isInteger(hour) && hour > 0 && hour < 24 ? hour : null;
}

async function cancelAll(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
}

async function schedule(hour: number, trainedToday: boolean): Promise<void> {
  await cancelAll();
  for (const { id, at } of planReminders(new Date(), hour, trainedToday)) {
    await Notifications.scheduleNotificationAsync({
      identifier: id,
      content: { title: 'Training today?', body: 'Log it when you are done. It takes a few seconds.' },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL_ID },
    });
  }
}

/** Turns reminders on at `hour`. Asks for permission; returns false when the user says no. */
export async function turnOnReminder(hour: number, trainedToday: boolean): Promise<boolean> {
  if (Platform.OS === 'android') {
    // Before the request: Android 13+ only shows its prompt once the app has a channel.
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Workout reminders',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const { granted } = await Notifications.requestPermissionsAsync();
  if (!granted) return false;
  await schedule(hour, trainedToday);
  await AsyncStorage.setItem(HOUR_KEY, String(hour));
  return true;
}

export async function turnOffReminder(): Promise<void> {
  if (!remindersSupported) return;
  await AsyncStorage.removeItem(HOUR_KEY);
  await cancelAll();
}

/** Plans the next days again; called whenever Today loads. Does nothing while reminders are off. */
export async function refreshReminders(trainedToday: boolean): Promise<void> {
  if (!remindersSupported) return;
  try {
    const hour = await getReminderHour();
    if (hour !== null) await schedule(hour, trainedToday);
  } catch (e: unknown) {
    console.warn('reminders not planned', e instanceof Error ? e.message : String(e));
  }
}

/** Drops today's reminder as soon as something is logged for today. */
export async function skipReminderFor(date: string): Promise<void> {
  if (!remindersSupported || date !== todayLocal()) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(reminderId(date));
  } catch (e: unknown) {
    console.warn('reminder not cancelled', e instanceof Error ? e.message : String(e));
  }
}

/** Whether Today should still offer reminders: they are off and the offer was not closed. */
export async function shouldOfferReminder(): Promise<boolean> {
  if (!remindersSupported) return false;
  const [hour, closed] = await Promise.all([getReminderHour(), AsyncStorage.getItem(OFFER_CLOSED_KEY)]);
  return hour === null && closed !== '1';
}

export function closeReminderOffer(): Promise<void> {
  return AsyncStorage.setItem(OFFER_CLOSED_KEY, '1');
}
