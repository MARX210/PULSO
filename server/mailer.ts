import nodemailer from "nodemailer";

// Envio grátis pelo Gmail (SMTP) com "senha de app".
// Variáveis na Vercel: GMAIL_USER e GMAIL_APP_PASSWORD.
const user = process.env.GMAIL_USER;
const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "");

const transporter = user && pass
  ? nodemailer.createTransport({ service: "gmail", auth: { user, pass } })
  : null;

export const mailConfigured = Boolean(transporter);

function resetEmailHtml(name: string, code: string) {
  const safeName = name.replace(/[&<>"']/g, "");
  return `<!DOCTYPE html><html lang="pt-BR"><body style="margin:0;background:#f4f4f4;padding:24px 12px;font-family:Arial,Helvetica,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;margin:0 auto;background:#0A0A0A;border-radius:16px">
    <tr><td style="padding:32px 24px;text-align:center;color:#ffffff">
      <div style="display:inline-block;width:48px;height:48px;line-height:48px;background:#00FF41;color:#000;font-weight:800;font-style:italic;font-size:26px">p</div>
      <h1 style="font-size:20px;margin:18px 0 6px">Redefinição de senha</h1>
      <p style="font-size:14px;color:#cfcfcf;margin:0 0 4px">Olá${safeName ? ", " + safeName.split(" ")[0] : ""}!</p>
      <p style="font-size:14px;color:#cfcfcf;margin:0">Use o código abaixo no PULSO para criar uma nova senha:</p>
      <div style="font-family:'Courier New',monospace;font-size:34px;font-weight:800;letter-spacing:8px;color:#00FF41;background:#111;border:1px solid #2a2a2a;border-radius:12px;padding:14px 6px;margin:22px 0">${code}</div>
      <p style="font-size:12px;color:#8c8c8c;margin:0">O código vale por 15 minutos. Se não foi você, ignore este e-mail — sua senha continua a mesma.</p>
    </td></tr>
  </table></body></html>`;
}

export async function sendResetCodeEmail(to: string, name: string, code: string): Promise<void> {
  if (!transporter) {
    if (process.env.VERCEL) {
      throw new Error("Envio de e-mail não configurado no servidor.");
    }
    // Ambiente local sem Gmail configurado: mostra o código no terminal.
    console.log(`\n[Pulso Mail - DEV] Código de recuperação para ${to}: ${code}\n`);
    return;
  }
  await transporter.sendMail({
    from: `"PULSO" <${user}>`,
    to,
    subject: "Seu código para redefinir a senha — PULSO",
    text: `Seu código para redefinir a senha do PULSO é ${code}. Ele vale por 15 minutos. Se não foi você, ignore este e-mail.`,
    html: resetEmailHtml(name, code),
  });
}
