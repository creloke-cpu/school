import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';

process.env.NODE_ENV = 'test';
const { app, pool } = await import('../server.js');
const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');
const users = {
  [hash('student')]: { id: 1, display_name: 'Student One', roles: ['student'] },
  [hash('instructor')]: { id: 2, display_name: 'Instructor Two', roles: ['instructor'] },
  [hash('other')]: { id: 3, display_name: 'Other Student', roles: ['student'] },
};
const notifications = [];
pool.query = async (sql, params = []) => {
  if (sql.includes('FROM sessions s JOIN users u')) return { rows: users[params[0]] ? [users[params[0]]] : [] };
  if (sql.includes('SELECT b.instructor_id,$3,$4')) {
    if (params[0] !== 10 || params[1] !== 1) return { rows: [] };
    const notification = { id: notifications.length + 1, user_id: 2, title: params[2], message: params[3], read_at: null, created_at: new Date().toISOString() };
    notifications.push(notification);
    return { rows: [notification] };
  }
  if (sql.includes('SELECT u.id, u.display_name') && sql.includes('FROM bookings b')) {
    return { rows: params[0] === 1 && params[1] === 2 ? [{ id: 1, display_name: 'Student One' }] : [] };
  }
  if (sql.includes('INSERT INTO notifications(user_id,title,message) VALUES')) {
    const notification = { id: notifications.length + 1, user_id: params[0], title: params[1], message: params[2], read_at: null, created_at: new Date().toISOString() };
    notifications.push(notification);
    return { rows: [notification] };
  }
  if (sql.startsWith('SELECT * FROM notifications')) return { rows: notifications.filter((item) => item.user_id === params[0]) };
  if (sql.startsWith('UPDATE notifications SET read_at')) {
    const items = notifications.filter((item) => item.user_id === params[0] && params[1].includes(item.id) && !item.read_at);
    for (const item of items) item.read_at = new Date().toISOString();
    return { rowCount: items.length };
  }
  throw new Error(`Unexpected query: ${sql}`);
};

const server = app.listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
const url = `http://127.0.0.1:${server.address().port}`;
test.after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  await pool.end();
});

const request = (path, session, options = {}) => fetch(`${url}${path}`, {
  ...options,
  headers: { 'Content-Type': 'application/json', ...(session ? { Cookie: `crelo_session=${session}` } : {}), ...options.headers },
});

test('student messages reach the assigned instructor and inbox read state is private', async () => {
  const sent = await request('/api/student/messages', 'student', {
    method: 'POST', body: JSON.stringify({ booking_id: 10, message: '  See you soon  ' }),
  });
  assert.equal(sent.status, 201);
  assert.equal((await sent.json()).message, 'See you soon');

  const forbidden = await request('/api/student/messages', 'other', {
    method: 'POST', body: JSON.stringify({ booking_id: 10, message: 'Hello' }),
  });
  assert.equal(forbidden.status, 404);
  const unauthenticated = await request('/api/notifications');
  assert.equal(unauthenticated.status, 401);

  const inbox = await (await request('/api/notifications', 'instructor')).json();
  assert.equal(inbox.length, 1);
  assert.equal(inbox[0].title, 'Message from Student One');
  assert.equal(inbox[0].read_at, null);
  const otherRead = await request('/api/notifications/read', 'other', {
    method: 'PATCH', body: JSON.stringify({ ids: [inbox[0].id] }),
  });
  assert.equal((await otherRead.json()).updated, 0);
  const ownerRead = await request('/api/notifications/read', 'instructor', {
    method: 'PATCH', body: JSON.stringify({ ids: [inbox[0].id] }),
  });
  assert.equal((await ownerRead.json()).updated, 1);
  assert.ok((await (await request('/api/notifications', 'instructor')).json())[0].read_at);
});

test('message and read endpoints reject invalid input', async () => {
  const empty = await request('/api/student/messages', 'student', {
    method: 'POST', body: JSON.stringify({ booking_id: 10, message: '   ' }),
  });
  assert.equal(empty.status, 400);
  const invalidIds = await request('/api/notifications/read', 'instructor', {
    method: 'PATCH', body: JSON.stringify({ ids: [] }),
  });
  assert.equal(invalidIds.status, 400);
});

test('instructors can send messages to their students, but not unrelated users', async () => {
  const sent = await request('/api/instructor/messages', 'instructor', {
    method: 'POST', body: JSON.stringify({ student_id: 1, message: 'See you then.' }),
  });
  assert.equal(sent.status, 201);
  const inbox = await (await request('/api/notifications', 'student')).json();
  assert.equal(inbox[0].title, 'Message from Instructor Two');
  assert.equal(inbox[0].message, 'See you then.');
  const unrelated = await request('/api/instructor/messages', 'instructor', {
    method: 'POST', body: JSON.stringify({ student_id: 3, message: 'Hello' }),
  });
  assert.equal(unrelated.status, 404);
});
