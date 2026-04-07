import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

const FROM_EMAIL = "BuilderScout <noreply@updates.builderscout.ai>";

export async function sendVerificationEmail(to: string, code: string): Promise<void> {
  const { error } = await resend.emails.send({
    from: FROM_EMAIL,
    to,
    subject: `${code} is your BuilderScout verification code`,
    html: `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#0a0a0a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,monospace;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#0a0a0a;padding:40px 20px;">
    <tr><td align="center">
      <table width="100%" cellpadding="0" cellspacing="0" style="max-width:460px;background-color:#111;border:1px solid rgba(255,255,255,0.05);border-radius:0;">
        <tr><td style="padding:32px 32px 24px;">
          <p style="margin:0 0 4px;font-size:10px;letter-spacing:0.15em;text-transform:uppercase;color:rgba(255,255,255,0.4);font-family:monospace;">BuilderScout</p>
          <h1 style="margin:0;font-size:20px;font-weight:600;color:#fff;font-family:monospace;">Verify your email</h1>
        </td></tr>
        <tr><td style="padding:0 32px;">
          <p style="margin:0 0 20px;font-size:14px;color:rgba(255,255,255,0.6);line-height:1.5;">Enter this code to verify your email address:</p>
          <div style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);padding:20px;text-align:center;margin:0 0 20px;">
            <span style="font-size:32px;font-weight:700;letter-spacing:0.3em;color:#fff;font-family:monospace;">${code}</span>
          </div>
          <p style="margin:0 0 8px;font-size:12px;color:rgba(255,255,255,0.35);font-family:monospace;">This code expires in 10 minutes.</p>
        </td></tr>
        <tr><td style="padding:24px 32px 32px;">
          <p style="margin:0;font-size:11px;color:rgba(255,255,255,0.25);font-family:monospace;">If you didn't request this, you can safely ignore this email.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`,
  });

  if (error) {
    console.error("[email] Resend error:", error);
    throw new Error("Failed to send verification email");
  }
}
