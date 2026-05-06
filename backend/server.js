require('dotenv').config();
const express     = require('express');
const cors        = require('cors');
const path        = require('path');

const authRoutes        = require('./routes/auth');
const groupRoutes       = require('./routes/groups');
const expenseRoutes     = require('./routes/expenses');
const invitationRoutes  = require('./routes/invitations');

const app  = express();
const PORT = process.env.PORT || 5000;

// ── Middleware ──────────────────────────────────────────────
app.use(cors({ origin: '*', methods: ['GET','POST','PUT','PATCH','DELETE'] }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ── Serve frontend ──────────────────────────────────────────
app.use(express.static(path.join(__dirname, '../frontend')));

// ── API Routes ──────────────────────────────────────────────
app.use('/api/auth',        authRoutes);
app.use('/api/groups',      groupRoutes);
app.use('/api/groups/:groupId/expenses', expenseRoutes);
app.use('/api/invitations', invitationRoutes);

// ── Health check ────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', version: '2.0', message: 'Quick Splitter API running 🚀' });
});

// ── Catch-all → SPA ─────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

// ── Global error handler ────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ message: 'Internal server error.' });
});

app.listen(PORT, () => {
  console.log(`🚀  Quick Splitter v2 running at http://localhost:${PORT}`);
});
