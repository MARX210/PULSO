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

// ─────────────── E-MAILS DE LEMBRETE ───────────────
export function appUrl(): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return "http://localhost:3000";
}

const safe = (s: string) => String(s || "").replace(/[&<>"']/g, "");

function shell(big: string, bigColor: string, lines: string[], button: string, unsubUrl?: string) {
  return `<!DOCTYPE html><html lang="pt-BR"><body style="margin:0;background:#f4f4f4;padding:24px 12px;font-family:Arial,Helvetica,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;margin:0 auto;background:#0A0A0A;border-radius:16px">
    <tr><td style="padding:30px 22px;text-align:center;color:#ffffff">
      <div style="display:inline-block;width:44px;height:44px;line-height:44px;background:#00FF41;color:#000;font-weight:800;font-style:italic;font-size:24px">p</div>
      <div style="font-size:38px;font-weight:800;font-style:italic;color:${bigColor};margin:18px 0 6px">${big}</div>
      ${lines.map((l) => `<p style="font-size:14px;color:#cfcfcf;margin:8px 0">${l}</p>`).join("")}
      <a href="${appUrl()}" style="display:inline-block;margin-top:12px;background:#00FF41;color:#000;font-family:'Courier New',monospace;font-weight:800;font-size:13px;padding:12px 18px;text-decoration:none">${button}</a>
    </td></tr>
  </table>
  ${unsubUrl ? `<p style="text-align:center;font-size:11px;color:#777;margin:12px 0 0">Você recebe porque autorizou lembretes no PULSO. <a href="${unsubUrl}" style="color:#555">Cancelar e-mails</a></p>` : ""}
  </body></html>`;
}

async function send(to: string, subject: string, html: string, text: string) {
  if (!transporter) {
    if (process.env.VERCEL) throw new Error("Envio de e-mail não configurado no servidor.");
    console.log(`\n[Pulso Mail - DEV] Para ${to}: ${subject}\n${text}\n`);
    return;
  }
  await transporter.sendMail({ from: `"PULSO" <${user}>`, to, subject, text, html });
}

export async function sendPendingEmail(to: string, name: string, streak: number, unsubUrl: string) {
  const first = safe(name).split(" ")[0];
  const n = Math.max(streak, 1);
  await send(
    to,
    "Marque o dia de hoje para não zerar sua sequência",
    shell(`${n} ${n === 1 ? "dia" : "dias"}`, "#FFC83D", [`Oi, ${first}! Faz 2 dias que você não marca nada no PULSO.`, "Treinou, folgou ou faltou? Um toque resolve e sua sequência continua viva."], "MARCAR AGORA", unsubUrl),
    `Oi, ${first}! Faz 2 dias que você não marca nada no PULSO. Marque hoje para não zerar sua sequência de ${n} dias: ${appUrl()}\n\nCancelar e-mails: ${unsubUrl}`
  );
}

export async function sendAwayEmail(to: string, name: string, days: number, unsubUrl: string) {
  const first = safe(name).split(" ")[0];
  await send(
    to,
    `Sentimos sua falta, ${first}`,
    shell(`${days} dias`, "#00FF41", [`Faz ${days} dias que você não aparece no PULSO.`, "Seu progresso está te esperando — volte com um treino leve hoje."], "VOLTAR AO PULSO", unsubUrl),
    `Faz ${days} dias que você não aparece no PULSO. Seu progresso está te esperando: ${appUrl()}\n\nCancelar e-mails: ${unsubUrl}`
  );
}

export async function sendPasswordChangeCode(to: string, name: string, code: string) {
  const first = safe(name).split(" ")[0];
  await send(
    to,
    "Confirme a troca da sua senha — PULSO",
    shell(code, "#00FF41", [`Oi, ${first}! Use este código para confirmar a troca de senha.`, "O código vale por 15 minutos. Se não foi você, ignore este e-mail e sua senha continua a mesma."], "ABRIR O PULSO"),
    `Seu código para confirmar a troca de senha do PULSO é ${code}. Vale por 15 minutos.`
  );
}
