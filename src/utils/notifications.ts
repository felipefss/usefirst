import { auth } from '../firebase';
import type { Locale } from '../i18n';
import type { DeliveryStatus, FoodGroup, PantryItem } from '../types';
import { getDaysRemaining } from './inventory';

async function getBearerAuthHeader(): Promise<Record<string, string>> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Authentication required.');
  }
  const token = await currentUser.getIdToken();
  return { Authorization: `Bearer ${token}` };
}

export type PushPermissionState = NotificationPermission | 'unsupported';

export function isPushSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getPushPermission(): PushPermissionState {
  if (!isPushSupported()) return 'unsupported';
  return Notification.permission;
}

export async function requestPushPermission(): Promise<PushPermissionState> {
  if (!isPushSupported()) return 'unsupported';
  const result = await Notification.requestPermission();
  return result;
}

export function sendBrowserPushNotification(
  title: string,
  body: string,
  tag = 'usefirst-expiration-alert',
): boolean {
  if (!isPushSupported() || Notification.permission !== 'granted') {
    return false;
  }
  try {
    const notification = new Notification(title, {
      body,
      tag,
      requireInteraction: false,
    });
    notification.onclick = () => {
      window.focus();
      notification.close();
    };
    return true;
  } catch {
    return false;
  }
}

export interface EmailDispatchResponse {
  deliveryStatus: DeliveryStatus;
  provider: string;
  message?: string;
  error?: string;
  htmlPreview?: string;
  textPreview?: string;
}

export async function dispatchEmailDigest(params: {
  recipient: string;
  subject: string;
  householdName: string;
  thresholdDays: number;
  locale: Locale;
  translateGroup: (group: FoodGroup) => string;
  items: PantryItem[];
}): Promise<EmailDispatchResponse> {
  const payloadItems = params.items.map((item) => ({
    name: item.name,
    foodGroup: item.foodGroup,
    foodGroupLabel: params.translateGroup(item.foodGroup),
    quantity: item.quantity,
    unit: item.unit,
    expirationDate: item.expirationDate,
    daysRemaining: getDaysRemaining(item.expirationDate),
    storageLocation: item.storageLocation,
  }));

  const authHeader = await getBearerAuthHeader();
  const response = await fetch('/api/notifications/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeader },
    body: JSON.stringify({
      recipient: params.recipient,
      subject: params.subject,
      householdName: params.householdName,
      thresholdDays: params.thresholdDays,
      locale: params.locale,
      items: payloadItems,
    }),
  });

  const data = (await response.json()) as EmailDispatchResponse;
  if (!response.ok && !data.deliveryStatus) {
    throw new Error(data.error || 'Failed to dispatch email notification.');
  }
  return data;
}

export async function dispatchWebhookAlert(params: {
  webhookUrl: string;
  subject: string;
  summary: string;
  locale: Locale;
  translateGroup: (group: FoodGroup) => string;
  items: PantryItem[];
}): Promise<{ deliveryStatus: DeliveryStatus; message?: string; error?: string }> {
  const payloadItems = params.items.map((item) => ({
    name: item.name,
    foodGroup: item.foodGroup,
    foodGroupLabel: params.translateGroup(item.foodGroup),
    quantity: item.quantity,
    unit: item.unit,
    expirationDate: item.expirationDate,
    daysRemaining: getDaysRemaining(item.expirationDate),
    storageLocation: item.storageLocation,
  }));

  const authHeader = await getBearerAuthHeader();
  const response = await fetch('/api/notifications/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeader },
    body: JSON.stringify({
      webhookUrl: params.webhookUrl,
      subject: params.subject,
      summary: params.summary,
      locale: params.locale,
      items: payloadItems,
    }),
  });

  const data = (await response.json()) as {
    deliveryStatus: DeliveryStatus;
    message?: string;
    error?: string;
  };
  if (!response.ok && !data.deliveryStatus) {
    throw new Error(data.error || 'Webhook request failed.');
  }
  return data;
}

export async function fetchServerHealth(): Promise<{
  ok: boolean;
  emailProvider: 'resend' | 'smtp' | 'none';
}> {
  const headers: Record<string, string> = {};
  if (auth.currentUser) {
    const token = await auth.currentUser.getIdToken();
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch('/api/health', { headers });
  if (!response.ok) {
    return {
      ok: false,
      emailProvider: 'none',
    };
  }
  const data = (await response.json()) as {
    ok?: boolean;
    emailProvider?: 'resend' | 'smtp' | 'none';
  };
  return {
    ok: Boolean(data.ok),
    emailProvider: data.emailProvider || 'none',
  };
}
