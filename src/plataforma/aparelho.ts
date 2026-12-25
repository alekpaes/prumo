/** Vibração e lembrete diário; só existem no app instalado. */
import type { AppState } from '../core/types';
import { env } from './ambiente';

export async function buzz(kind: 'toque' | 'pronto'): Promise<void> {
  if (env !== 'app') return;
  try {
    const { Haptics, ImpactStyle, NotificationType } = await import('@capacitor/haptics');
    if (kind === 'toque') await Haptics.impact({ style: ImpactStyle.Light });
    else await Haptics.notification({ type: NotificationType.Success });
  } catch {
    // Aparelho sem vibração.
  }
}

export const hasReminder = env === 'app';

/** Devolve false quando a pessoa não autorizou notificações. */
export async function setReminder(r: AppState['reminder']): Promise<boolean> {
  if (!hasReminder) return false;
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  await LocalNotifications.cancel({ notifications: [{ id: 1 }] });
  if (!r.on) return true;
  const { display } = await LocalNotifications.requestPermissions();
  if (display !== 'granted') return false;
  await LocalNotifications.schedule({
    notifications: [{
      id: 1, title: 'Hora de se pesar', body: 'Pés descalços e antes do café, para comparar com os outros dias.',
      schedule: { on: { hour: r.hour, minute: r.minute }, allowWhileIdle: true },
    }],
  });
  return true;
}
