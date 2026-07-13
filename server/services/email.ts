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

function plainHtml(title: string, bodyHtml: string, unsubUrl?: string): string {
  const footer = unsubUrl
    ? `<p style="margin:32px 0 0;font-size:11px;color:#999;">You're receiving this because you have a verified email on BuilderScout. <a href="${unsubUrl}" style="color:#999;">Unsubscribe</a></p>`
    : "";
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>${title}</title></head>
<body style="margin:0;padding:0;background:#fff;font-family:Arial,Helvetica,sans-serif;color:#111;">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
<tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td style="padding-bottom:24px;border-bottom:1px solid #e5e5e5;">
<p style="margin:0;font-size:11px;letter-spacing:0.1em;text-transform:uppercase;color:#999;">BuilderScout</p>
</td></tr>
<tr><td style="padding-top:24px;">${bodyHtml}${footer}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

export async function sendBuilderAlert(
  to: string,
  builderName: string,
  alertType: string,
  details: Record<string, unknown>,
  unsubUrl: string,
): Promise<void> {
  let subject = "";
  let bodyHtml = "";
  const portalUrl = process.env.APP_URL ?? "https://builderscout.ai";

  if (alertType === "lock") {
    const amount = details.amount as number;
    const locker = details.lockerName as string;
    subject = `${amount.toLocaleString()} SCOUT locked on you`;
    bodyHtml = `
<h2 style="margin:0 0 8px;font-size:20px;font-weight:700;">New conviction: ${amount.toLocaleString()} SCOUT</h2>
<p style="margin:0 0 24px;font-size:14px;color:#555;">${locker} just locked ${amount.toLocaleString()} SCOUT on your builder profile.</p>
<ul style="margin:0 0 24px;padding:0 0 0 18px;font-size:14px;color:#333;line-height:1.8;">
  <li>Amount locked: <strong>${amount.toLocaleString()} SCOUT</strong></li>
  <li>This earns you a 1% builder fee on this transaction.</li>
  <li>Your score helps determine the value of each conviction unit.</li>
</ul>
<a href="${portalUrl}/portal" style="display:inline-block;padding:10px 20px;background:#111;color:#fff;text-decoration:none;font-size:13px;font-weight:600;">View your profile</a>`;
  } else if (alertType === "score") {
    const oldScore = details.oldScore as number;
    const newScore = details.newScore as number;
    const delta = details.delta as number;
    subject = `Your BQI score jumped +${delta} points`;
    bodyHtml = `
<h2 style="margin:0 0 8px;font-size:20px;font-weight:700;">Score update: ${oldScore} → ${newScore}</h2>
<p style="margin:0 0 24px;font-size:14px;color:#555;">Your Builder Quality Index rose by <strong>+${delta} points</strong>.</p>
<ul style="margin:0 0 24px;padding:0 0 0 18px;font-size:14px;color:#333;line-height:1.8;">
  <li>Previous BQI: <strong>${oldScore}</strong></li>
  <li>New BQI: <strong>${newScore}</strong></li>
  <li>Higher scores increase the value of conviction units locked on you.</li>
</ul>
<a href="${portalUrl}/portal" style="display:inline-block;padding:10px 20px;background:#111;color:#fff;text-decoration:none;font-size:13px;font-weight:600;">View your dashboard</a>`;
  } else if (alertType === "fee") {
    const feeAmount = details.feeAmount as number;
    subject = `You earned ${feeAmount.toLocaleString()} SCOUT in fees`;
    bodyHtml = `
<h2 style="margin:0 0 8px;font-size:20px;font-weight:700;">Fee earnings: ${feeAmount.toLocaleString()} SCOUT</h2>
<p style="margin:0 0 24px;font-size:14px;color:#555;">You earned builder fees from recent trading activity on your profile.</p>
<ul style="margin:0 0 24px;padding:0 0 0 18px;font-size:14px;color:#333;line-height:1.8;">
  <li>Fee earned: <strong>${feeAmount.toLocaleString()} SCOUT</strong></li>
  <li>Builder fees (1%) accrue every time SCOUT is locked on you.</li>
  <li>View your full earnings breakdown in the portal.</li>
</ul>
<a href="${portalUrl}/portal" style="display:inline-block;padding:10px 20px;background:#111;color:#fff;text-decoration:none;font-size:13px;font-weight:600;">View earnings</a>`;
  } else if (alertType === "milestone") {
    const milestone = details.milestone as string;
    subject = `Milestone reached: ${milestone}`;
    bodyHtml = `
<h2 style="margin:0 0 8px;font-size:20px;font-weight:700;">New milestone</h2>
<p style="margin:0 0 24px;font-size:14px;color:#555;">Congratulations — you've reached a new milestone on BuilderScout.</p>
<div style="border:1px solid #e5e5e5;padding:16px 20px;margin:0 0 24px;font-size:15px;font-weight:700;">${milestone}</div>
<a href="${portalUrl}/portal" style="display:inline-block;padding:10px 20px;background:#111;color:#fff;text-decoration:none;font-size:13px;font-weight:600;">View your profile</a>`;
  } else {
    subject = `BuilderScout update for ${builderName}`;
    bodyHtml = `<p style="font-size:14px;color:#333;">You have a new update on BuilderScout.</p>
<a href="${portalUrl}/portal" style="display:inline-block;padding:10px 20px;background:#111;color:#fff;text-decoration:none;font-size:13px;font-weight:600;">Open portal</a>`;
  }

  const { error } = await resend.emails.send({
    from: FROM_EMAIL,
    to,
    subject,
    html: plainHtml(subject, bodyHtml, unsubUrl),
  });
  if (error) {
    console.error("[email] sendBuilderAlert error:", error);
    throw new Error("Failed to send builder alert email");
  }
}

export async function sendBuilderDigest(
  to: string,
  builderName: string,
  stats: { score: number; bqiScore: number; archetype: string; totalScoutLocked: number; rank?: number },
  unsubUrl: string,
  signal?: { type: string; subject: string; details: Record<string, unknown>; previewText: string },
): Promise<void> {
  const portalUrl = process.env.APP_URL ?? "https://builderscout.ai";
  const subject = signal?.subject ?? `Your BuilderScout weekly summary`;

  let leadHtml = "";
  if (signal?.type === "rank" && stats.rank) {
    leadHtml = `<p style="margin:0 0 16px;font-size:14px;color:#555;">You're ranked <strong>#${stats.rank}</strong> on the BuilderScout leaderboard. Keep building to climb higher.</p>`;
  } else if (signal?.type === "lock") {
    leadHtml = `<p style="margin:0 0 16px;font-size:14px;color:#555;"><strong>${stats.totalScoutLocked.toLocaleString()} SCOUT</strong> is currently backing your builder profile. Strong conviction from the community.</p>`;
  } else if (signal?.type === "score") {
    leadHtml = `<p style="margin:0 0 16px;font-size:14px;color:#555;">Your Builder Quality Index of <strong>${stats.bqiScore}</strong> puts you in the <strong>${stats.archetype}</strong> category.</p>`;
  } else {
    leadHtml = `<p style="margin:0 0 16px;font-size:14px;color:#555;">Here's your BuilderScout snapshot.</p>`;
  }

  const bodyHtml = `
<h2 style="margin:0 0 8px;font-size:20px;font-weight:700;">Hey ${builderName},</h2>
${leadHtml}
<table cellpadding="0" cellspacing="0" style="width:100%;margin-bottom:24px;border:1px solid #e5e5e5;">
<tr style="background:#f9f9f9;">
  <td style="padding:10px 14px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#999;border-bottom:1px solid #e5e5e5;" colspan="2">Your metrics</td>
</tr>
<tr>
  <td style="padding:10px 14px;font-size:13px;color:#333;border-bottom:1px solid #f0f0f0;">Composite Score</td>
  <td style="padding:10px 14px;font-size:13px;font-weight:700;text-align:right;border-bottom:1px solid #f0f0f0;">${stats.score}</td>
</tr>
<tr>
  <td style="padding:10px 14px;font-size:13px;color:#333;border-bottom:1px solid #f0f0f0;">Builder Quality Index (BQI)</td>
  <td style="padding:10px 14px;font-size:13px;font-weight:700;text-align:right;border-bottom:1px solid #f0f0f0;">${stats.bqiScore}</td>
</tr>
<tr>
  <td style="padding:10px 14px;font-size:13px;color:#333;border-bottom:1px solid #f0f0f0;">Archetype</td>
  <td style="padding:10px 14px;font-size:13px;font-weight:700;text-align:right;border-bottom:1px solid #f0f0f0;">${stats.archetype}</td>
</tr>
${stats.rank ? `<tr>
  <td style="padding:10px 14px;font-size:13px;color:#333;border-bottom:1px solid #f0f0f0;">Leaderboard Rank</td>
  <td style="padding:10px 14px;font-size:13px;font-weight:700;text-align:right;border-bottom:1px solid #f0f0f0;">#${stats.rank}</td>
</tr>` : ""}
<tr>
  <td style="padding:10px 14px;font-size:13px;color:#333;">Total SCOUT locked</td>
  <td style="padding:10px 14px;font-size:13px;font-weight:700;text-align:right;">${stats.totalScoutLocked.toLocaleString()} SCOUT</td>
</tr>
</table>
<a href="${portalUrl}/portal" style="display:inline-block;padding:10px 20px;background:#111;color:#fff;text-decoration:none;font-size:13px;font-weight:600;">Open your portal</a>`;

  const { error } = await resend.emails.send({
    from: FROM_EMAIL,
    to,
    subject,
    html: plainHtml(subject, bodyHtml, unsubUrl),
  });
  if (error) {
    console.error("[email] sendBuilderDigest error:", error);
    throw new Error("Failed to send builder digest email");
  }
}
