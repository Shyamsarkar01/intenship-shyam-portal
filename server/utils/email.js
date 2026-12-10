const nodemailer = require("nodemailer");

function createTransport() {
  if (!process.env.SMTP_HOST) return null;

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: process.env.SMTP_USER ? {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASSWORD
    } : undefined
  });
}

async function sendAuthEmail({ to, subject, text, html }) {
  const transport = createTransport();
  if (!transport) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SMTP is not configured");
    }
    return false;
  }

  await transport.sendMail({
    from: process.env.EMAIL_FROM || process.env.SMTP_USER,
    to,
    subject,
    text,
    html
  });
  return true;
}

module.exports = { sendAuthEmail };
