import crypto from 'crypto';
import webPush from 'web-push';
import { pool } from './db.js';

const publicKey = process.env.VAPID_PUBLIC_KEY;
const privateKey = process.env.VAPID_PRIVATE_KEY;
const subject = process.env.VAPID_SUBJECT;
const configured = Boolean(publicKey && privateKey && subject);

if (configured) webPush.setVapidDetails(subject, publicKey, privateKey);
else console.warn('Push notifications are disabled: set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT.');

export function pushPublicKey() {
  if (!configured) {
    const error = new Error('Push notifications are not configured.');
    error.status = 503;
    throw error;
  }
  return publicKey;
}

export function validSubscription(subscription) {
  try {
    const url = new URL(subscription.endpoint);
    const key = Buffer.from(subscription.keys.p256dh, 'base64url');
    const auth = Buffer.from(subscription.keys.auth, 'base64url');
    return url.protocol === 'https:' && url.hostname === 'fcm.googleapis.com'
      && !url.username && !url.password && !url.port
      && url.pathname.startsWith('/fcm/send/')
      && key.length === 65 && key[0] === 4 && auth.length === 16;
  } catch {
    return false;
  }
}

export async function registerSubscription(userId, cookie, subscription) {
  pushPublicKey();
  const sessionHash = crypto.createHash('sha256').update(cookie).digest('hex');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const session = (await client.query(
      'SELECT id FROM sessions WHERE session_hash=$1 AND user_id=$2 AND expires_at>NOW() FOR UPDATE',
      [sessionHash, userId],
    )).rows[0];
    if (!session) {
      const error = new Error('Your session has expired. Please sign in again.');
      error.status = 401;
      throw error;
    }
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [subscription.endpoint]);
    await client.query(
      'DELETE FROM push_subscriptions WHERE endpoint=$1 AND (user_id<>$2 OR session_id<>$3)',
      [subscription.endpoint, userId, session.id],
    );
    await client.query(
      `INSERT INTO push_subscriptions(user_id,session_id,endpoint,p256dh,auth) VALUES($1,$2,$3,$4,$5)
       ON CONFLICT(endpoint) DO UPDATE SET p256dh=EXCLUDED.p256dh,auth=EXCLUDED.auth`,
      [userId, session.id, subscription.endpoint, subscription.keys.p256dh, subscription.keys.auth],
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function enqueueReminders() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(`
      WITH due AS (
        SELECT b.id, b.starts_at, recipients.user_id, offsets.hours_before
        FROM bookings b
        CROSS JOIN LATERAL (VALUES (b.student_id), (b.instructor_id)) recipients(user_id)
        CROSS JOIN (VALUES (24), (1)) offsets(hours_before)
        JOIN users u ON u.id=recipients.user_id AND u.active=true
        WHERE b.status='confirmed' AND b.starts_at>NOW()
          AND b.starts_at <= NOW() + offsets.hours_before * INTERVAL '1 hour'
          AND (offsets.hours_before=1 OR b.starts_at>NOW()+INTERVAL '1 hour')
          AND b.created_at <= b.starts_at - offsets.hours_before * INTERVAL '1 hour'
      )
      INSERT INTO lesson_reminders(booking_id,starts_at,user_id,hours_before)
      SELECT id,starts_at,user_id,hours_before FROM due
      ON CONFLICT DO NOTHING
      RETURNING booking_id,starts_at,user_id,hours_before`);
    for (const reminder of rows) {
      const notification = (await client.query(
        `INSERT INTO notifications(user_id,title,message)
         VALUES($1,'Lesson reminder',$2) RETURNING id`,
        [reminder.user_id, `You have a lesson in approximately ${reminder.hours_before === 24 ? '24 hours' : '1 hour'}.`],
      )).rows[0];
      await client.query(
        'UPDATE push_delivery_queue SET booking_id=$1,booking_starts_at=$2 WHERE notification_id=$3',
        [reminder.booking_id, reminder.starts_at, notification.id],
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function deliverQueued() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(`
      SELECT q.id,q.attempts,q.created_at,q.booking_id,q.booking_starts_at,
             ps.endpoint,ps.p256dh,ps.auth,s.expires_at,u.active,
             b.status booking_status,b.starts_at current_starts_at
      FROM push_delivery_queue q
      JOIN push_subscriptions ps ON ps.id=q.subscription_id
      JOIN sessions s ON s.id=ps.session_id
      JOIN users u ON u.id=ps.user_id
      LEFT JOIN bookings b ON b.id=q.booking_id
      WHERE q.next_attempt_at<=NOW()
      ORDER BY q.id LIMIT 20 FOR UPDATE OF q SKIP LOCKED`);
    for (const row of rows) {
      const staleReminder = row.booking_id && (row.booking_status !== 'confirmed'
        || +row.current_starts_at !== +row.booking_starts_at || +row.current_starts_at <= Date.now());
      if (Date.now() - +row.created_at > 86400000 && row.attempts) {
        console.error('Push delivery expired after repeated failures:', row.id);
      }
      if (!row.active || +row.expires_at <= Date.now() || staleReminder || Date.now() - +row.created_at > 86400000) {
        await client.query('DELETE FROM push_delivery_queue WHERE id=$1', [row.id]);
        continue;
      }
      try {
        await webPush.sendNotification(
          { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
          JSON.stringify({ title: 'FirstGear', body: 'You have an update. Open FirstGear to view it.' }),
          { TTL: row.booking_id ? 60 : 3600, timeout: 10000 },
        );
        await client.query('DELETE FROM push_delivery_queue WHERE id=$1', [row.id]);
      } catch (error) {
        if (error.statusCode === 404 || error.statusCode === 410) {
          await client.query('DELETE FROM push_subscriptions WHERE endpoint=$1', [row.endpoint]);
        } else {
          console.error('Push delivery failed:', error.statusCode || error.message);
          await client.query(`UPDATE push_delivery_queue SET attempts=attempts+1,next_attempt_at=NOW()+INTERVAL '5 minutes' WHERE id=$1`, [row.id]);
        }
      }
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function processPushNotifications() {
  await enqueueReminders();
  await deliverQueued();
}

export function startPushWorker() {
  if (!configured) return;
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await processPushNotifications();
    } catch (error) {
      console.error('Push worker failed:', error.message);
    } finally {
      running = false;
    }
  };
  void run();
  setInterval(run, 60000).unref();
}
