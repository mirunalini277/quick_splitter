# ⚡ Quick Splitter v2

A full-stack expense splitting web app with email invitations, group management, and payment tracking.

**Stack:** HTML · CSS · Vanilla JS · Node.js · Express · MySQL · Nodemailer

---

## 📁 Project Structure

```
quick-splitter/
├── backend/
│   ├── db/
│   │   ├── schema.sql          ← Run once to create MySQL tables
│   │   └── db.js               ← MySQL connection pool
│   ├── middleware/
│   │   └── auth.js             ← JWT verification
│   ├── routes/
│   │   ├── auth.js             ← Register & Login
│   │   ├── groups.js           ← Groups + member management
│   │   ├── expenses.js         ← Expenses + settlements + paid status
│   │   └── invitations.js      ← Accept/Decline email links
│   ├── utils/
│   │   └── email.js            ← Nodemailer email sender
│   ├── server.js               ← Express entry point
│   ├── package.json
│   └── .env.example            ← Copy to .env and fill in
└── frontend/
    └── index.html              ← Full single-page app
```

---

## 🚀 Setup (Step by Step)

### Step 1 — Install Node.js & MySQL
Make sure you have:
- Node.js v18+  → https://nodejs.org
- MySQL 8.0+    → https://dev.mysql.com/downloads/

### Step 2 — Set Up the Database

```bash
mysql -u root -p < backend/db/schema.sql
```
Type your MySQL password when asked. This creates all tables.

### Step 3 — Configure `.env`

```bash
cd backend
cp .env.example .env
```

Open `.env` and fill in:

```env
PORT=5000

DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=YOUR_MYSQL_PASSWORD_HERE
DB_NAME=quick_splitter

JWT_SECRET=any_long_random_string_at_least_32_chars

# Gmail settings for invitation emails
EMAIL_USER=youremail@gmail.com
EMAIL_PASS=your_16_char_app_password    # See below for how to get this

APP_URL=http://localhost:5000
```

### Step 4 — Get Gmail App Password (for emails)

1. Go to **myaccount.google.com → Security**
2. Enable **2-Step Verification** (if not already)
3. Search for **"App Passwords"**
4. Select app: **Mail** → Generate
5. Copy the **16-character code** (no spaces) → paste into `EMAIL_PASS`

### Step 5 — Install & Run

```bash
cd backend
npm install
npm start
```

You should see:
```
✅  MySQL connected successfully
🚀  Quick Splitter v2 running at http://localhost:5000
```

Open **http://localhost:5000** in your browser. Done! 🎉

---

## ✨ Features

### 👤 User Identity & Group Access
- Register/Login with JWT authentication
- Groups are accessible based on **email** — if your email is invited, you see the group after logging in
- When you register, any pending invitations for your email are **auto-accepted**

### 📧 Invite System
- When creating a group, add members by **name + email**
- Each member gets an **invitation email** with Accept / Decline buttons
- Status tracked: `pending` → `accepted` / `declined`
- Only **accepted** members appear in expense splitting

### 👥 Group Management (Owner Only)
- Edit group name
- Add new members (sends email invite)
- Remove existing members
- View all members with their invitation status

### 💰 Expense Management
- Add expenses with name, amount, UPI ID
- Select which accepted members are involved
- Expense creator is always automatically included
- **Delete expense** (creator only) — with confirmation dialog
- **Mark as Paid** checkbox for each participant (creator only)
- Visual badge when all participants have settled

### 🎨 UI/UX
- Loading spinners on all async actions
- Confirmation dialogs before deletes/removes
- Toast notifications for success/error
- Empty states with helpful messages
- Status badges: Accepted (green), Pending (orange), Declined (red)

---

## 🌐 API Reference

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/auth/register` | ❌ | Register user |
| POST | `/api/auth/login` | ❌ | Login, get JWT |
| GET | `/api/groups` | ✅ | My groups (email-based) |
| POST | `/api/groups` | ✅ | Create group + send invites |
| GET | `/api/groups/:id` | ✅ | Group detail + expenses |
| PUT | `/api/groups/:id` | ✅ | Edit group name (owner) |
| DELETE | `/api/groups/:id` | ✅ | Delete group (owner) |
| POST | `/api/groups/:id/members` | ✅ | Add member + send invite (owner) |
| DELETE | `/api/groups/:id/members/:mid` | ✅ | Remove member (owner) |
| POST | `/api/groups/:id/expenses` | ✅ | Add expense |
| GET | `/api/groups/:id/expenses/:eid/settlement` | ✅ | Settlement breakdown |
| PATCH | `/api/groups/:id/expenses/:eid/participants/:mid/paid` | ✅ | Mark paid/unpaid |
| DELETE | `/api/groups/:id/expenses/:eid` | ✅ | Delete expense (creator) |
| GET | `/api/invitations/accept?token=xxx` | ❌ | Accept invite via email link |
| GET | `/api/invitations/decline?token=xxx` | ❌ | Decline invite via email link |

---

## 🗄️ Database Schema

```
users                → id, name, email, password
groups               → id, name, created_by
group_members        → id, group_id, name, email, invitation_status (pending/accepted/declined)
expenses             → id, group_id, created_by, name, amount, upi_id
expense_participants → id, expense_id, group_member_id, paid, paid_at
invitation_tokens    → id, group_member_id, token, expires_at
```

---

## ❓ Troubleshooting

| Problem | Fix |
|---------|-----|
| MySQL connection failed | Check DB_PASSWORD in .env |
| Emails not sending | Check EMAIL_USER and EMAIL_PASS (must be App Password, not Gmail password) |
| "Invalid token" | Re-login — JWT may have expired |
| Port 5000 in use | Change PORT in .env to 3000 or 8080 |
| Members not seeing group | They need to click Accept in their invitation email |
