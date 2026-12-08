// Supabase Edge Function: send-reminders
// Деплой: supabase functions deploy send-reminders --no-verify-jwt
// Секреты:
//   supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:admin@example.com

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const VAPID_PUBLIC_KEY = Deno.env.get('VAPID_PUBLIC_KEY') || '';
const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY') || '';
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') || 'mailto:taskflow@example.com';

if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
}

Deno.serve(async (_req) => {
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
    return new Response(JSON.stringify({ error: 'VAPID keys not configured' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const now = new Date();
  const minDate = new Date(now.getTime() - 24 * 3600 * 1000).toISOString().slice(0, 10);
  const maxDate = new Date(now.getTime() + 24 * 3600 * 1000).toISOString().slice(0, 10);

  const { data: tasks, error } = await supabase
    .from('tasks')
    .select('id, user_id, title, due_date, due_time, reminder_min')
    .eq('status', 'active')
    .is('notified_at', null)
    .not('due_date', 'is', null)
    .not('due_time', 'is', null)
    .gte('due_date', minDate)
    .lte('due_date', maxDate);

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  let sentCount = 0;

  for (const task of tasks || []) {
    const tzOffset = '+03:00';
    const taskDate = new Date(`${task.due_date}T${task.due_time}:00${tzOffset}`);
    const offsetMin = typeof task.reminder_min === 'number' ? task.reminder_min : 0;
    const triggerTs = taskDate.getTime() - offsetMin * 60 * 1000;

    if (now.getTime() >= triggerTs && now.getTime() <= triggerTs + 15 * 60 * 1000) {
      const { data: subs } = await supabase
        .from('push_subscriptions')
        .select('*')
        .eq('user_id', task.user_id);

      const payload = JSON.stringify({
        title: `Напоминание: ${task.title}`,
        body: offsetMin > 0 ? `Через ${offsetMin} мин (${task.due_time})` : `Время задачи (${task.due_time})`,
        data: { taskId: task.id }
      });

      for (const sub of subs || []) {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth }
            },
            payload
          );
          sentCount++;
        } catch (err: any) {
          if (err?.statusCode === 404 || err?.statusCode === 410) {
            await supabase.from('push_subscriptions').delete().eq('id', sub.id);
          }
        }
      }

      await supabase
        .from('tasks')
        .update({ notified_at: now.toISOString() })
        .eq('id', task.id);
    }
  }

  return new Response(JSON.stringify({ ok: true, sent: sentCount }), {
    headers: { 'Content-Type': 'application/json' }
  });
});
