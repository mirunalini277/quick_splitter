
CREATE DATABASE IF NOT EXISTS quick_splitter
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE quick_splitter;

CREATE TABLE IF NOT EXISTS users (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  name       VARCHAR(100)  NOT NULL,
  email      VARCHAR(255)  NOT NULL UNIQUE,
  password   VARCHAR(255)  NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS `groups` (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  name       VARCHAR(150)  NOT NULL,
  created_by INT           NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
);

-- ── Group Members ──────────────────────────────────────────
-- email is now NOT NULL
-- invitation_status: pending → accepted/declined
CREATE TABLE IF NOT EXISTS group_members (
  id                 INT AUTO_INCREMENT PRIMARY KEY,
  group_id           INT           NOT NULL,
  name               VARCHAR(100)  NOT NULL,
  email              VARCHAR(255)  NOT NULL,          -- mandatory
  invitation_status  ENUM('pending','accepted','declined') DEFAULT 'pending',
  invited_at         TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  responded_at       TIMESTAMP NULL,
  UNIQUE KEY uq_group_email (group_id, email),
  FOREIGN KEY (group_id) REFERENCES `groups`(id) ON DELETE CASCADE
);

-- ── Expenses ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS expenses (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  group_id    INT            NOT NULL,
  created_by  INT            NOT NULL,
  name        VARCHAR(200)   NOT NULL,
  amount      DECIMAL(10,2)  NOT NULL,
  upi_id      VARCHAR(100),
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (group_id)   REFERENCES `groups`(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES users(id)    ON DELETE CASCADE
);

-- ── Expense Participants ───────────────────────────────────
-- paid field added
CREATE TABLE IF NOT EXISTS expense_participants (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  expense_id        INT           NOT NULL,
  group_member_id   INT           NOT NULL,
  paid              BOOLEAN       DEFAULT FALSE,
  paid_at           TIMESTAMP NULL,
  UNIQUE KEY uq_exp_mem (expense_id, group_member_id),
  FOREIGN KEY (expense_id)      REFERENCES expenses(id)      ON DELETE CASCADE,
  FOREIGN KEY (group_member_id) REFERENCES group_members(id) ON DELETE CASCADE
);

-- ── Invitation Tokens ──────────────────────────────────────
-- For accept/decline links in emails
CREATE TABLE IF NOT EXISTS invitation_tokens (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  group_member_id INT        NOT NULL,
  token          VARCHAR(64) NOT NULL UNIQUE,
  expires_at     TIMESTAMP   NOT NULL,
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (group_member_id) REFERENCES group_members(id) ON DELETE CASCADE
);
