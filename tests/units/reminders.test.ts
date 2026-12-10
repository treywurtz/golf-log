import * as N from 'expo-notifications';
import { describe, cleanReminders, message } from '../../golf-log-native/src/lib/reminderPlan';
import { loadReminders, saveReminders } from '../../golf-log-native/src/lib/reminders';
let pass = 0, fail = 0; const check = (l: string, ok: boolean, d = '') => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + l + (ok ? '' : '  ' + d)); };
const calls = (N as any).__calls;
(async () => {
  check('describe weekly', describe({ every: 'weekly', weekday: 1, day: 1, hour: 19, minute: 0 }) === 'Every Sunday at 7 pm');
  check('describe monthly', describe({ every: 'monthly', weekday: 1, day: 15, hour: 8, minute: 0 }) === 'The 15th of every month at 8 am');
  check('describe daily noon', describe({ every: 'daily', weekday: 1, day: 1, hour: 12, minute: 30 }) === 'Every day at 12:30 pm');
  check('bad saved data cleaned', JSON.stringify(cleanReminders({ golf: { every: 'hourly', hour: 99, day: 31 } }).golf) === JSON.stringify({ every: 'off', weekday: 1, day: 1, hour: 19, minute: 0 }));
  check('golf message opens round form', message('golf', 'weekly').url === '/round' && /this week/.test(message('golf', 'weekly').body));
  check('life message opens event form', message('life', 'monthly').url === '/event' && /this month/.test(message('life', 'monthly').title));

  (N as any).__perm({ granted: false, canAskAgain: true, next: { granted: true } });
  const r = await saveReminders({ golf: { every: 'weekly', weekday: 2, day: 1, hour: 18, minute: 0 }, life: { every: 'monthly', weekday: 1, day: 28, hour: 20, minute: 0 } });
  const sched = calls.filter((c: any) => c[0] === 'sched').map((c: any) => c[1]);
  check('asks permission the first time', calls.some((c: any) => c[0] === 'ask') && r === 'ok');
  check('weekly golf trigger', JSON.stringify(sched[0].trigger) === JSON.stringify({ type: 'weekly', weekday: 2, hour: 18, minute: 0 }), JSON.stringify(sched[0]));
  check('monthly life trigger', JSON.stringify(sched[1].trigger) === JSON.stringify({ type: 'monthly', day: 28, hour: 20, minute: 0 }));
  check('tap data points to forms', sched[0].content.data.url === '/round' && sched[1].content.data.url === '/event');
  const back = await loadReminders();
  check('saved and loaded back', back.golf.weekday === 2 && back.life.day === 28);

  calls.length = 0;
  await saveReminders({ golf: { ...back.golf, every: 'off' }, life: { ...back.life, every: 'off' } });
  check('turning both off cancels and schedules nothing', calls.length === 1 && calls[0][0] === 'cancel');

  calls.length = 0; (N as any).__perm({ granted: false, canAskAgain: false });
  const d = await saveReminders({ golf: { ...back.golf, every: 'daily' }, life: back.life });
  check('notifications blocked in Settings: says so, schedules nothing', d === 'denied' && !calls.some((c: any) => c[0] === 'sched'));
  console.log(`\n${pass}/${pass + fail} passed`);
})();
