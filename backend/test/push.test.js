import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import { validSubscription } from '../src/push.js';
import { pool } from '../src/db.js';

test.after(async () => pool.end());

test('only accepts well-formed Android push subscriptions at the Google endpoint', () => {
  const keys = {
    p256dh: Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 1)]).toString('base64url'),
    auth: Buffer.alloc(16, 2).toString('base64url'),
  };
  const subscription = { endpoint: 'https://fcm.googleapis.com/fcm/send/example', keys };
  assert.equal(validSubscription(subscription), true);
  assert.equal(validSubscription({ ...subscription, endpoint: 'https://fcm.googleapis.com.evil.example/fcm/send/example' }), false);
  assert.equal(validSubscription({ ...subscription, endpoint: 'https://localhost/fcm/send/example' }), false);
  assert.equal(validSubscription({ ...subscription, keys: { ...keys, auth: 'invalid' } }), false);
  assert.equal(validSubscription({ endpoint: subscription.endpoint }), false);
});

test('service worker displays and opens a push notification', async () => {
  const handlers = {};
  const shown = [];
  const opened = [];
  const self = {
    registration: {
      scope: 'https://first-gear.example/',
      showNotification: async (title, options) => shown.push({ title, options }),
    },
    location: { origin: 'https://first-gear.example' },
    clients: {
      matchAll: async () => [],
      openWindow: async (url) => opened.push(url),
    },
    addEventListener: (name, handler) => { handlers[name] = handler; },
  };
  const script = await fs.readFile(new URL('../../frontend/public/sw.js', import.meta.url), 'utf8');
  vm.runInNewContext(script, { self, URL });
  let task;
  handlers.push({ data: { json: () => ({ title: 'FirstGear', body: 'Open the app.' }) }, waitUntil: (promise) => { task = promise; } });
  await task;
  assert.equal(shown[0].title, 'FirstGear');
  assert.equal(shown[0].options.body, 'Open the app.');
  let closed = false;
  handlers.notificationclick({ notification: { close: () => { closed = true; } }, waitUntil: (promise) => { task = promise; } });
  await task;
  assert.equal(closed, true);
  assert.deepEqual(opened, ['/']);
});
