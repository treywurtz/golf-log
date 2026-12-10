const calls = []; let perm = { granted: false, canAskAgain: true };
module.exports = {
  SchedulableTriggerInputTypes: { DAILY: 'daily', WEEKLY: 'weekly', MONTHLY: 'monthly' },
  setNotificationHandler: () => {}, cancelAllScheduledNotificationsAsync: async () => calls.push(['cancel']),
  getPermissionsAsync: async () => perm, requestPermissionsAsync: async () => { calls.push(['ask']); return perm.next || perm; },
  scheduleNotificationAsync: async (r) => { calls.push(['sched', r]); return 'id'; },
  useLastNotificationResponse: () => null, clearLastNotificationResponse: () => {},
  __calls: calls, __perm: (p) => { perm = p; },
};
