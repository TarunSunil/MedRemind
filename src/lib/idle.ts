type IdleWindow = Window & {
  requestIdleCallback?: (callback: IdleRequestCallback, options?: IdleRequestOptions) => number
  cancelIdleCallback?: (id: number) => void
}

export function scheduleIdleTask(callback: () => void, timeout = 1_200) {
  const target = window as IdleWindow
  if (typeof target.requestIdleCallback === 'function') {
    const id = target.requestIdleCallback.call(target, callback, { timeout })
    return () => target.cancelIdleCallback?.call(target, id)
  }
  const id = window.setTimeout(callback, 1)
  return () => window.clearTimeout(id)
}
