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
    const notification = { id: notifications.length + 1, user_id: 2, sender_id: params[1], title: params[2], message: params[3], read_at: null, created_at: new Date().toISOString() };
    notifications.push(notification);
    return { rows: [notification] };
  }
  if (sql.includes('SELECT u.id, u.display_name') && sql.includes('FROM bookings b')) {
    return { rows: params[0] === 1 && params[1] === 2 ? [{ id: 1, display_name: 'Student One' }] : [] };
  }
  if (sql.includes('FROM notifications n JOIN users recipient')) {
    const original = notifications.find((item) => item.id === params[0] && item.user_id === params[1]);
    if (!original) return { rows: [] };
    const recipient = original.sender_id || params[4];
    if (!recipient || recipient === params[1] || (original.sender_id && params[4] && original.sender_id !== params[4])) return { rows: [] };
    if (!original.sender_id && (!original.title.startsWith('Message from ') || !((params[1] === 2 && recipient === 1) || (params[1] === 1 && recipient === 2)))) return { rows: [] };
    const notification = { id: notifications.length + 1, user_id: recipient, sender_id: params[1], title: params[2], message: params[3], read_at: null, created_at: new Date().toISOString() };
    notifications.push(notification);
    return { rows: [notification] };
  }
  if (sql.includes('MAX(b.starts_at) AS latest_lesson')) {
    const original = notifications.find((item) => item.id === params[0] && item.user_id === params[1] && !item.sender_id && item.title.startsWith('Message from '));
    if (!original) return { rows: [] };
    return { rows: params[1] === 2 ? [{ id: 1, display_name: 'Student One', latest_lesson: '2027-01-02T10:00:00Z' }] : [] };
  }
  if (sql.includes('INSERT INTO notifications(user_id,title,message,sender_id) VALUES')) {
    const notification = { id: notifications.length + 1, user_id: params[0], sender_id: params[3], title: params[1], message: params[2], read_at: null, created_at: new Date().toISOString() };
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

test('only the recipient can reply, and replies can be answered in both directions', async () => {
  const instructorInbox = await (await request('/api/notifications', 'instructor')).json();
  const original = instructorInbox.find((item) => item.message === 'See you soon');
  const unauthorized = await request(`/api/notifications/${original.id}/reply`, 'other', {
    method: 'POST', body: JSON.stringify({ message: 'Not my message' }),
  });
  assert.equal(unauthorized.status, 404);
  const blank = await request(`/api/notifications/${original.id}/reply`, 'instructor', {
    method: 'POST', body: JSON.stringify({ message: '  ' }),
  });
  assert.equal(blank.status, 400);
  const firstReply = await request(`/api/notifications/${original.id}/reply`, 'instructor', {
    method: 'POST', body: JSON.stringify({ message: '  See you then.  ' }),
  });
  assert.equal(firstReply.status, 201);
  const replyId = (await firstReply.json()).id;
  const studentInbox = await (await request('/api/notifications', 'student')).json();
  const reply = studentInbox.find((item) => item.id === replyId);
  assert.equal(reply.sender_id, 2);
  assert.equal(reply.message, 'See you then.');
  const secondReply = await request(`/api/notifications/${replyId}/reply`, 'student', {
    method: 'POST', body: JSON.stringify({ message: 'Thanks!' }),
  });
  assert.equal(secondReply.status, 201);
  const updatedInbox = await (await request('/api/notifications', 'instructor')).json();
  assert.ok(updatedInbox.some((item) => item.message === 'Thanks!' && item.sender_id === 1));

  notifications.push({ id: 999, user_id: 2, sender_id: null, title: 'Message from Student One', message: 'Old message' });
  const noRecipient = await request('/api/notifications/999/reply', 'instructor', {
    method: 'POST', body: JSON.stringify({ message: 'Reply' }),
  });
  assert.equal(noRecipient.status, 404);
  const recipients = await (await request('/api/notifications/999/reply-recipients', 'instructor')).json();
  assert.deepEqual(recipients.map((item) => item.id), [1]);
  const unauthorizedRecipients = await (await request('/api/notifications/999/reply-recipients', 'other')).json();
  assert.deepEqual(unauthorizedRecipients, []);
  const wrongRecipient = await request('/api/notifications/999/reply', 'instructor', {
    method: 'POST', body: JSON.stringify({ message: 'Reply', recipient_id: 3 }),
  });
  assert.equal(wrongRecipient.status, 404);
  const legacy = await request('/api/notifications/999/reply', 'instructor', {
    method: 'POST', body: JSON.stringify({ message: 'Reply', recipient_id: 1 }),
  });
  assert.equal(legacy.status, 201);
});
