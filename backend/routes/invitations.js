const express = require('express');
const db      = require('../db/db');

const router = express.Router();

// Helper: render a nice HTML response page
function htmlPage(title, emoji, message, color) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title} — Quick Splitter</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, sans-serif; background: #eaf0fb; display: flex; align-items: center; justify-content: center; min-height: 100vh; }
    .card { background: #fff; border-radius: 16px; padding: 48px 40px; text-align: center; max-width: 420px; box-shadow: 0 4px 24px rgba(0,0,0,0.10); }
    .emoji { font-size: 3.5rem; margin-bottom: 18px; }
    h1 { color: #1a2a4a; font-size: 1.5rem; margin-bottom: 12px; }
    p { color: #607d8b; font-size: 1rem; line-height: 1.6; margin-bottom: 24px; }
    a { display: inline-block; background: ${color}; color: #fff; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 1rem; }
  </style>
</head>
<body>
  <div class="card">
    <div class="emoji">${emoji}</div>
    <h1>${title}</h1>
    <p>${message}</p>
    <a href="/">Open Quick Splitter</a>
  </div>
</body>
</html>`;
}

// GET /api/invitations/accept?token=xxx
router.get('/accept', async (req, res) => {
  try {
    const { token } = req.query;
    if (!token)
      return res.status(400).send(htmlPage('Invalid Link', '❌', 'This invitation link is invalid.', '#e53935'));

    const [tokens] = await db.query(
      `SELECT it.*, gm.name AS member_name, gm.email, g.name AS group_name
       FROM invitation_tokens it
       JOIN group_members gm ON gm.id = it.group_member_id
       JOIN \`groups\` g ON g.id = gm.group_id
       WHERE it.token = ?`,
      [token]
    );

    if (tokens.length === 0)
      return res.status(404).send(htmlPage('Link Not Found', '🔍', 'This invitation link is invalid or has already been used.', '#e53935'));

    const inv = tokens[0];

    if (new Date() > new Date(inv.expires_at))
      return res.status(410).send(htmlPage('Link Expired', '⏰', 'This invitation link has expired. Ask the group creator to re-invite you.', '#ff6f00'));

    // Accept the invitation
    await db.query(
      `UPDATE group_members
       SET invitation_status = 'accepted', responded_at = NOW()
       WHERE id = ?`,
      [inv.group_member_id]
    );

    // Delete used token
    await db.query('DELETE FROM invitation_tokens WHERE token = ?', [token]);

    return res.send(htmlPage(
      'Invitation Accepted!',
      '🎉',
      `You have successfully joined <strong>"${inv.group_name}"</strong>. Open Quick Splitter to start splitting expenses with your group!`,
      '#43a047'
    ));
  } catch (err) {
    console.error('Accept invitation error:', err);
    return res.status(500).send(htmlPage('Error', '⚠️', 'Something went wrong. Please try again.', '#e53935'));
  }
});

// GET /api/invitations/decline?token=xxx
router.get('/decline', async (req, res) => {
  try {
    const { token } = req.query;
    if (!token)
      return res.status(400).send(htmlPage('Invalid Link', '❌', 'This invitation link is invalid.', '#e53935'));

    const [tokens] = await db.query(
      `SELECT it.*, gm.name AS member_name, g.name AS group_name
       FROM invitation_tokens it
       JOIN group_members gm ON gm.id = it.group_member_id
       JOIN \`groups\` g ON g.id = gm.group_id
       WHERE it.token = ?`,
      [token]
    );

    if (tokens.length === 0)
      return res.status(404).send(htmlPage('Link Not Found', '🔍', 'This invitation link is invalid or has already been used.', '#e53935'));

    const inv = tokens[0];

    await db.query(
      `UPDATE group_members
       SET invitation_status = 'declined', responded_at = NOW()
       WHERE id = ?`,
      [inv.group_member_id]
    );

    await db.query('DELETE FROM invitation_tokens WHERE token = ?', [token]);

    return res.send(htmlPage(
      'Invitation Declined',
      '👋',
      `You have declined the invitation to <strong>"${inv.group_name}"</strong>. You can always ask the group creator to invite you again.`,
      '#1976d2'
    ));
  } catch (err) {
    console.error('Decline invitation error:', err);
    return res.status(500).send(htmlPage('Error', '⚠️', 'Something went wrong. Please try again.', '#e53935'));
  }
});

module.exports = router;
