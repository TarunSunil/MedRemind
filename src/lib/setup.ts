export type SetupNotificationState = NotificationPermission | 'unsupported' | 'continued'

export function shouldShowSetup({
  setupDone,
  notif,
  soundTested,
}: {
  setupDone: boolean
  notif: SetupNotificationState
  soundTested: boolean
}): boolean {
  if (setupDone) return false
  return !(soundTested && (notif === 'granted' || notif === 'unsupported' || notif === 'continued'))
}
