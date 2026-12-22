const express = require('express');
const path = require('path');

const app = express();
const port = process.env.PORT || 3000;
app.use(express.json({ limit: '50kb' }));
app.use(express.static(path.join(__dirname, '..', 'frontend')));

const STATUSES = ['todo', 'doing', 'done'];
const PRIORITIES = ['low', 'medium', 'high'];
const seed = [
  { title: 'Connect custom domain', notes: 'Point DNS to the live server', status: 'done', priority: 'high' },
  { title: 'Enable HTTPS / SSL', notes: 'Certificate issued and auto-renewing', status: 'done', priority: 'high' },
  { title: 'Test database backup', notes: 'Restore check before handover', status: 'doing', priority: 'medium' },
  { title: 'Write handover notes', notes: 'URLs, restart steps and support window', status: 'todo', priority: 'medium' },
];

let pool = null;
let memory = [];
let nextId = 1;

async function init() {
  if (process.env.DATABASE_URL) {
    const { Pool } = require('pg');
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    await pool.query(`CREATE TABLE IF NOT EXISTS tasks (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      notes TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'todo',
      priority TEXT NOT NULL DEFAULT 'medium',
      created_at TIMESTAMPTZ DEFAULT now(),
      updated_at TIMESTAMPTZ DEFAULT now()
    )`);
    const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM tasks');
    if (rows[0].n === 0) {
      for (const t of seed) {
        await pool.query('INSERT INTO tasks(title,notes,status,priority) VALUES($1,$2,$3,$4)',
          [t.title, t.notes, t.status, t.priority]);
      }
    }
  } else {
    memory = seed.map(t => ({ id: nextId++, ...t, created_at: new Date().toISOString() }));
  }
}

function clean(body, partial = false) {
  const out = {};
  if (!partial || body.title !== undefined) {
    const title = String(body.title || '').trim().slice(0, 120);
    if (!title) return null;
    out.title = title;
  }
  if (body.notes !== undefined) out.notes = String(body.notes || '').trim().slice(0, 500);
  if (body.status !== undefined) out.status = STATUSES.includes(body.status) ? body.status : 'todo';
  if (body.priority !== undefined) out.priority = PRIORITIES.includes(body.priority) ? body.priority : 'medium';
  return out;
}

app.get('/api/health', async (req, res) => {
  try {
    if (pool) await pool.query('SELECT 1');
    res.json({ status: 'ok', database: pool ? 'connected' : 'demo-memory', app: 'LaunchBoard' });
  } catch { res.status(503).json({ status: 'error', database: 'unreachable' }); }
});

app.get('/api/tasks', async (req, res) => {
  try {
    if (pool) {
      const { rows } = await pool.query('SELECT id,title,notes,status,priority,created_at FROM tasks ORDER BY id DESC');
      return res.json({ tasks: rows });
    }
    res.json({ tasks: [...memory].sort((a, b) => b.id - a.id) });
  } catch { res.status(500).json({ error: 'Could not load tasks' }); }
});

app.post('/api/tasks', async (req, res) => {
  const data = clean(req.body || {});
  if (!data) return res.status(400).json({ error: 'Task title is required' });
  data.notes = data.notes || ''; data.status = data.status || 'todo'; data.priority = data.priority || 'medium';
  try {
    if (pool) {
      const { rows } = await pool.query(
        'INSERT INTO tasks(title,notes,status,priority) VALUES($1,$2,$3,$4) RETURNING id,title,notes,status,priority,created_at',
        [data.title, data.notes, data.status, data.priority]);
      return res.status(201).json({ task: rows[0] });
    }
    const task = { id: nextId++, ...data, created_at: new Date().toISOString() };
    memory.push(task);
    res.status(201).json({ task });
  } catch { res.status(500).json({ error: 'Could not create task' }); }
});

app.patch('/api/tasks/:id', async (req, res) => {
  const id = Number(req.params.id);
  const data = clean(req.body || {}, true);
  if (!id || !data || Object.keys(data).length === 0) return res.status(400).json({ error: 'Nothing to update' });
  try {
    if (pool) {
      const keys = Object.keys(data);
      const sets = keys.map((k, i) => `${k}=$${i + 1}`).join(',');
      const { rows } = await pool.query(
        `UPDATE tasks SET ${sets}, updated_at=now() WHERE id=$${keys.length + 1} RETURNING id,title,notes,status,priority,created_at`,
        [...keys.map(k => data[k]), id]);
      if (!rows[0]) return res.status(404).json({ error: 'Task not found' });
      return res.json({ task: rows[0] });
    }
    const task = memory.find(t => t.id === id);
    if (!task) return res.status(404).json({ error: 'Task not found' });
    Object.assign(task, data);
    res.json({ task });
  } catch { res.status(500).json({ error: 'Could not update task' }); }
});

app.delete('/api/tasks/:id', async (req, res) => {
  const id = Number(req.params.id);
  try {
    if (pool) {
      const r = await pool.query('DELETE FROM tasks WHERE id=$1', [id]);
      if (!r.rowCount) return res.status(404).json({ error: 'Task not found' });
    } else {
      const before = memory.length;
      memory = memory.filter(t => t.id !== id);
      if (memory.length === before) return res.status(404).json({ error: 'Task not found' });
    }
    res.json({ deleted: true });
  } catch { res.status(500).json({ error: 'Could not delete task' }); }
});

app.get('/api/stats', async (req, res) => {
  try {
    let tasks;
    if (pool) tasks = (await pool.query('SELECT status FROM tasks')).rows;
    else tasks = memory;
    res.json({
      total: tasks.length,
      todo: tasks.filter(t => t.status === 'todo').length,
      doing: tasks.filter(t => t.status === 'doing').length,
      done: tasks.filter(t => t.status === 'done').length,
    });
  } catch { res.status(500).json({ error: 'Could not load stats' }); }
});

init()
  .then(() => app.listen(port, () => console.log(`LaunchBoard listening on ${port}`)))
  .catch(err => { console.error('Init failed', err); process.exit(1); });
