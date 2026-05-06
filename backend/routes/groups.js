const express = require('express');
const crypto  = require('crypto');
const db      = require('../db/db');
const auth    = require('../middleware/auth');
const { sendInvitationEmail } = require('../utils/email');

const router = express.Router();
router.use(auth);

// ── Helper: generate secure token ──────────────────────────
function makeToken() {
  return crypto.randomBytes(32).toString('hex');
}

// ── Helper: send invite for a group_member row ──────────────
async function sendInvite(conn, memberId, memberName, memberEmail, groupName, inviterName) {
  const token     = makeToken();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

  // Store token
  await conn.query(
    'INSERT INTO invitation_tokens (group_member_id, token, expires_at) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE token=VALUES(token), expires_at=VALUES(expires_at)',
    [memberId, token, expiresAt]
  );

  const base       = process.env.APP_URL || 'http://localhost:5000';
  const acceptUrl  = `${base}/api/invitations/accept?token=${token}`;
  const declineUrl = `${base}/api/invitations/decline?token=${token}`;

  await sendInvitationEmail({
    toEmail: memberEmail,
    toName: memberName,
    groupName,
    inviterName,
    acceptUrl,
    declineUrl,
  });
}

// ── GET /api/groups ─────────────────────────────────────────
// Returns all groups where user's email has an accepted membership
router.get('/', async (req, res) => {
  try {
    const [groups] = await db.query(
      `SELECT g.id, g.name, g.created_by, g.created_at,
              (g.created_by = ?) AS is_owner,
              COUNT(DISTINCT CASE WHEN gm.invitation_status = 'accepted' THEN gm.id END) AS member_count,
              COUNT(DISTINCT e.id) AS expense_count
       FROM \`groups\` g
       JOIN group_members gm ON gm.group_id = g.id AND gm.email = ? AND gm.invitation_status = 'accepted'
       LEFT JOIN group_members gm2 ON gm2.group_id = g.id AND gm2.invitation_status = 'accepted'
       LEFT JOIN expenses e ON e.group_id = g.id
       GROUP BY g.id
       ORDER BY g.created_at DESC`,
      [req.user.id, req.user.email]
    );
    return res.json({ groups });
  } catch (err) {
    console.error('Get groups error:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
});

// ── POST /api/groups ────────────────────────────────────────
router.post('/', async (req, res) => {
  const conn = await db.getConnection();
  try {
    const { name, members } = req.body;
    // members: [{ name, email }]

    if (!name || !name.trim())
      return res.status(400).json({ message: 'Group name is required.' });

    if (!Array.isArray(members) || members.length === 0)
      return res.status(400).json({ message: 'Add at least one member.' });

    // Validate all members have email
    for (const m of members) {
      if (!m.name || !m.name.trim())
        return res.status(400).json({ message: 'All members must have a name.' });
      if (!m.email || !m.email.trim())
        return res.status(400).json({ message: `Email is required for member "${m.name}".` });
    }

    await conn.beginTransaction();

    // Create group
    const [groupResult] = await conn.query(
      'INSERT INTO `groups` (name, created_by) VALUES (?, ?)',
      [name.trim(), req.user.id]
    );
    const groupId = groupResult.insertId;

    // Add creator as accepted member
    await conn.query(
      `INSERT INTO group_members (group_id, name, email, invitation_status, responded_at)
       VALUES (?, ?, ?, 'accepted', NOW())`,
      [groupId, req.user.name, req.user.email]
    );

    // Add other members as pending
    const addedMembers = [];
    for (const m of members) {
      const memberEmail = m.email.toLowerCase().trim();

      // Skip if same as creator
      if (memberEmail === req.user.email) continue;

      // Check if already added (duplicate email in form)
      if (addedMembers.includes(memberEmail)) continue;
      addedMembers.push(memberEmail);

      const [memberResult] = await conn.query(
        `INSERT INTO group_members (group_id, name, email, invitation_status)
         VALUES (?, ?, ?, 'pending')`,
        [groupId, m.name.trim(), memberEmail]
      );

      // Send invitation email (non-blocking)
      await sendInvite(conn, memberResult.insertId, m.name.trim(), memberEmail, name.trim(), req.user.name);
    }

    await conn.commit();

    return res.status(201).json({
      message: 'Group created! Invitations sent to members.',
      group: { id: groupId, name: name.trim() }
    });
  } catch (err) {
    await conn.rollback();
    console.error('Create group error:', err);
    return res.status(500).json({ message: 'Server error.' });
  } finally {
    conn.release();
  }
});

// ── GET /api/groups/:id ─────────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const groupId = req.params.id;

    // User must be an accepted member
    const [access] = await db.query(
      `SELECT gm.id FROM group_members gm
       WHERE gm.group_id = ? AND gm.email = ? AND gm.invitation_status = 'accepted'`,
      [groupId, req.user.email]
    );
    if (access.length === 0)
      return res.status(404).json({ message: 'Group not found or access denied.' });

    const [groups] = await db.query(
      'SELECT *, (created_by = ?) AS is_owner FROM `groups` WHERE id = ?',
      [req.user.id, groupId]
    );
    if (groups.length === 0)
      return res.status(404).json({ message: 'Group not found.' });

    const group = groups[0];

    // All members (all statuses) — for group management view
    const [allMembers] = await db.query(
      'SELECT id, name, email, invitation_status FROM group_members WHERE group_id = ? ORDER BY id',
      [groupId]
    );

    // Only accepted members — for expense splitting
    const acceptedMembers = allMembers.filter(m => m.invitation_status === 'accepted');

    // Expenses with participants
    const [expenses] = await db.query(
      `SELECT e.id, e.name, e.amount, e.upi_id, e.created_at,
              u.name AS created_by_name, u.id AS created_by_id
       FROM expenses e
       JOIN users u ON u.id = e.created_by
       WHERE e.group_id = ?
       ORDER BY e.created_at DESC`,
      [groupId]
    );

    for (const exp of expenses) {
      const [participants] = await db.query(
        `SELECT gm.id, gm.name, gm.email, ep.paid, ep.paid_at
         FROM expense_participants ep
         JOIN group_members gm ON gm.id = ep.group_member_id
         WHERE ep.expense_id = ?`,
        [exp.id]
      );
      exp.participants = participants;
      exp.is_mine = exp.created_by_id === req.user.id;
    }

    return res.json({
      group: {
        ...group,
        all_members: allMembers,
        members: acceptedMembers,
        expenses,
      }
    });
  } catch (err) {
    console.error('Get group error:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
});

// ── PUT /api/groups/:id ─────────────────────────────────────
// Edit group name (owner only)
router.put('/:id', async (req, res) => {
  try {
    const { name } = req.body;
    if (!name || !name.trim())
      return res.status(400).json({ message: 'Group name is required.' });

    const [result] = await db.query(
      'UPDATE `groups` SET name = ? WHERE id = ? AND created_by = ?',
      [name.trim(), req.params.id, req.user.id]
    );
    if (result.affectedRows === 0)
      return res.status(403).json({ message: 'Not found or not authorized.' });

    return res.json({ message: 'Group name updated.' });
  } catch (err) {
    console.error('Update group error:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
});

// ── POST /api/groups/:id/members ────────────────────────────
// Add new member (owner only)
router.post('/:id/members', async (req, res) => {
  const conn = await db.getConnection();
  try {
    const groupId = req.params.id;
    const { name, email } = req.body;

    if (!name || !email)
      return res.status(400).json({ message: 'Name and email are required.' });

    // Verify ownership
    const [groups] = await conn.query(
      'SELECT * FROM `groups` WHERE id = ? AND created_by = ?',
      [groupId, req.user.id]
    );
    if (groups.length === 0)
      return res.status(403).json({ message: 'Not authorized.' });

    const memberEmail = email.toLowerCase().trim();

    // Check duplicate
    const [existing] = await conn.query(
      'SELECT id FROM group_members WHERE group_id = ? AND email = ?',
      [groupId, memberEmail]
    );
    if (existing.length > 0)
      return res.status(409).json({ message: 'This email is already in the group.' });

    await conn.beginTransaction();

    const [memberResult] = await conn.query(
      `INSERT INTO group_members (group_id, name, email, invitation_status)
       VALUES (?, ?, ?, 'pending')`,
      [groupId, name.trim(), memberEmail]
    );

    await sendInvite(conn, memberResult.insertId, name.trim(), memberEmail, groups[0].name, req.user.name);

    await conn.commit();

    return res.status(201).json({ message: `Invitation sent to ${memberEmail}.` });
  } catch (err) {
    await conn.rollback();
    console.error('Add member error:', err);
    return res.status(500).json({ message: 'Server error.' });
  } finally {
    conn.release();
  }
});

// ── DELETE /api/groups/:id/members/:memberId ─────────────────
// Remove member (owner only, cannot remove self)
router.delete('/:id/members/:memberId', async (req, res) => {
  try {
    const { id: groupId, memberId } = req.params;

    // Verify ownership
    const [groups] = await db.query(
      'SELECT id FROM `groups` WHERE id = ? AND created_by = ?',
      [groupId, req.user.id]
    );
    if (groups.length === 0)
      return res.status(403).json({ message: 'Not authorized.' });

    // Cannot remove the creator's own member record
    const [member] = await db.query(
      'SELECT email FROM group_members WHERE id = ? AND group_id = ?',
      [memberId, groupId]
    );
    if (member.length === 0)
      return res.status(404).json({ message: 'Member not found.' });
    if (member[0].email === req.user.email)
      return res.status(400).json({ message: 'Cannot remove yourself from the group.' });

    await db.query('DELETE FROM group_members WHERE id = ? AND group_id = ?', [memberId, groupId]);

    return res.json({ message: 'Member removed.' });
  } catch (err) {
    console.error('Remove member error:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
});

// ── DELETE /api/groups/:id ──────────────────────────────────
router.delete('/:id', async (req, res) => {
  try {
    const [result] = await db.query(
      'DELETE FROM `groups` WHERE id = ? AND created_by = ?',
      [req.params.id, req.user.id]
    );
    if (result.affectedRows === 0)
      return res.status(403).json({ message: 'Not found or not authorized.' });

    return res.json({ message: 'Group deleted.' });
  } catch (err) {
    console.error('Delete group error:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
});

module.exports = router;
