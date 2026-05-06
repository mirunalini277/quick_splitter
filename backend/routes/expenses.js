const express = require('express');
const db      = require('../db/db');
const auth    = require('../middleware/auth');

const router = express.Router({ mergeParams: true });
router.use(auth);

// ── POST /api/groups/:groupId/expenses ──────────────────────
router.post('/', async (req, res) => {
  const conn = await db.getConnection();
  try {
    const { groupId } = req.params;
    const { name, amount, upi_id, participant_ids } = req.body;

    if (!name || !amount)
      return res.status(400).json({ message: 'Expense name and amount are required.' });
    if (isNaN(amount) || Number(amount) <= 0)
      return res.status(400).json({ message: 'Amount must be a positive number.' });

    // Verify user is accepted member of this group
    const [access] = await conn.query(
      `SELECT gm.id FROM group_members gm
       WHERE gm.group_id = ? AND gm.email = ? AND gm.invitation_status = 'accepted'`,
      [groupId, req.user.email]
    );
    if (access.length === 0)
      return res.status(403).json({ message: 'Access denied.' });

    const creatorMemberId = access[0].id;

    await conn.beginTransaction();

    const [expResult] = await conn.query(
      'INSERT INTO expenses (group_id, created_by, name, amount, upi_id) VALUES (?, ?, ?, ?, ?)',
      [groupId, req.user.id, name.trim(), parseFloat(amount), upi_id || null]
    );
    const expenseId = expResult.insertId;

    // Always include creator; add selected others
    const allIds = new Set([creatorMemberId]);
    if (Array.isArray(participant_ids)) {
      participant_ids.forEach(id => allIds.add(Number(id)));
    }

    for (const memberId of allIds) {
      await conn.query(
        'INSERT INTO expense_participants (expense_id, group_member_id, paid) VALUES (?, ?, ?)',
        [expenseId, memberId, memberId === creatorMemberId] // creator is auto-marked as paid
      );
    }

    await conn.commit();

    return res.status(201).json({ message: 'Expense added successfully.', expenseId });
  } catch (err) {
    await conn.rollback();
    console.error('Add expense error:', err);
    return res.status(500).json({ message: 'Server error.' });
  } finally {
    conn.release();
  }
});

// ── GET /api/groups/:groupId/expenses/:expenseId/settlement ──
router.get('/:expenseId/settlement', async (req, res) => {
  try {
    const { groupId, expenseId } = req.params;

    const [expenses] = await db.query(
      `SELECT e.*, u.name AS created_by_name, u.email AS created_by_email
       FROM expenses e JOIN users u ON u.id = e.created_by
       WHERE e.id = ? AND e.group_id = ?`,
      [expenseId, groupId]
    );
    if (expenses.length === 0)
      return res.status(404).json({ message: 'Expense not found.' });

    const expense = expenses[0];

    const [participants] = await db.query(
      `SELECT gm.id, gm.name, gm.email, ep.paid, ep.paid_at
       FROM expense_participants ep
       JOIN group_members gm ON gm.id = ep.group_member_id
       WHERE ep.expense_id = ?`,
      [expenseId]
    );

    const share = (parseFloat(expense.amount) / participants.length).toFixed(2);

    const settlements = participants
      .filter(p => p.email !== expense.created_by_email)
      .map(p => ({
        member_id:   p.id,
        member_name: p.name,
        member_email: p.email,
        owes_to:     expense.created_by_name,
        amount:      parseFloat(share),
        paid:        p.paid,
        paid_at:     p.paid_at,
      }));

    return res.json({
      expense: {
        id:          expense.id,
        name:        expense.name,
        amount:      parseFloat(expense.amount),
        upi_id:      expense.upi_id,
        created_by:  expense.created_by_name,
        created_by_email: expense.created_by_email,
        created_at:  expense.created_at,
      },
      total_participants: participants.length,
      share_per_person:   parseFloat(share),
      settlements,
    });
  } catch (err) {
    console.error('Settlement error:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
});

// ── PATCH /api/groups/:groupId/expenses/:expenseId/participants/:memberId/paid
// Mark a participant as paid / unpaid
router.patch('/:expenseId/participants/:memberId/paid', async (req, res) => {
  try {
    const { expenseId, memberId } = req.params;
    const { paid } = req.body; // boolean

    // Only expense creator can update payment status
    const [expenses] = await db.query(
      'SELECT created_by FROM expenses WHERE id = ?',
      [expenseId]
    );
    if (expenses.length === 0)
      return res.status(404).json({ message: 'Expense not found.' });
    if (expenses[0].created_by !== req.user.id)
      return res.status(403).json({ message: 'Only the expense creator can update payment status.' });

    await db.query(
      `UPDATE expense_participants
       SET paid = ?, paid_at = ?
       WHERE expense_id = ? AND group_member_id = ?`,
      [paid ? 1 : 0, paid ? new Date() : null, expenseId, memberId]
    );

    return res.json({ message: `Marked as ${paid ? 'paid' : 'unpaid'}.` });
  } catch (err) {
    console.error('Update paid error:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
});

// ── DELETE /api/groups/:groupId/expenses/:expenseId ──────────
router.delete('/:expenseId', async (req, res) => {
  try {
    const { groupId, expenseId } = req.params;

    const [result] = await db.query(
      'DELETE FROM expenses WHERE id = ? AND group_id = ? AND created_by = ?',
      [expenseId, groupId, req.user.id]
    );
    if (result.affectedRows === 0)
      return res.status(403).json({ message: 'Not found or not authorized.' });

    return res.json({ message: 'Expense deleted.' });
  } catch (err) {
    console.error('Delete expense error:', err);
    return res.status(500).json({ message: 'Server error.' });
  }
});

module.exports = router;
