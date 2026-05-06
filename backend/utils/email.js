const nodemailer = require('nodemailer');
require('dotenv').config();

// Create reusable transporter
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,   // Gmail App Password
  },
});

/**
 * Send a group invitation email.
 * @param {object} opts
 * @param {string} opts.toEmail      - Recipient email
 * @param {string} opts.toName       - Recipient name
 * @param {string} opts.groupName    - Name of the group
 * @param {string} opts.inviterName  - Name of the person who created the group
 * @param {string} opts.acceptUrl    - Full URL to accept
 * @param {string} opts.declineUrl   - Full URL to decline
 */
async function sendInvitationEmail({ toEmail, toName, groupName, inviterName, acceptUrl, declineUrl }) {
  const mailOptions = {
    from: `"Quick Splitter" <${process.env.EMAIL_USER}>`,
    to: toEmail,
    subject: `You're invited to join "${groupName}" on Quick Splitter`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 520px; margin: auto; border: 1px solid #e0e0e0; border-radius: 10px; overflow: hidden;">
        
        <!-- Header -->
        <div style="background: #1a2a4a; padding: 24px 32px;">
          <h1 style="color: #fff; margin: 0; font-size: 22px;">⚡ Quick Splitter</h1>
        </div>

        <!-- Body -->
        <div style="padding: 32px;">
          <h2 style="color: #1a2a4a; margin-top: 0;">Hi ${toName}! 👋</h2>
          <p style="color: #444; font-size: 15px; line-height: 1.6;">
            <strong>${inviterName}</strong> has invited you to join the group 
            <strong>"${groupName}"</strong> on Quick Splitter — the easy way to split bills with friends!
          </p>

          <p style="color: #444; font-size: 15px; line-height: 1.6;">
            Click below to respond to your invitation:
          </p>

          <!-- Buttons -->
          <div style="margin: 28px 0; display: flex; gap: 12px;">
            <a href="${acceptUrl}"
               style="background: #43a047; color: #fff; padding: 12px 28px; border-radius: 8px;
                      text-decoration: none; font-weight: bold; font-size: 15px; margin-right: 12px;">
              ✅ Accept Invitation
            </a>
            <a href="${declineUrl}"
               style="background: #e53935; color: #fff; padding: 12px 28px; border-radius: 8px;
                      text-decoration: none; font-weight: bold; font-size: 15px;">
              ❌ Decline
            </a>
          </div>

          <p style="color: #888; font-size: 13px;">
            This invitation link expires in 7 days. If you didn't expect this email, you can safely ignore it.
          </p>
        </div>

        <!-- Footer -->
        <div style="background: #f5f5f5; padding: 16px 32px; text-align: center;">
          <p style="color: #aaa; font-size: 12px; margin: 0;">Quick Splitter · Split bills, not friendships 💙</p>
        </div>
      </div>
    `,
  };

  try {
    await transporter.sendMail(mailOptions);
    console.log(`📧  Invitation email sent to ${toEmail}`);
    return true;
  } catch (err) {
    // Don't crash the app if email fails — just log it
    console.error(`❌  Email failed for ${toEmail}:`, err.message);
    return false;
  }
}

module.exports = { sendInvitationEmail };
