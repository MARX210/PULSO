import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, Eye, EyeOff, Check } from "lucide-react";
import PasswordStrengthIndicator from "./PasswordStrengthIndicator";
import { checkPasswordStrength } from "../lib/passwordUtils";

type Step = "email" | "code" | "password" | "done";

interface ForgotPasswordProps {
  initialEmail?: string;
  onBack: (email?: string) => void;
}

async function postJson(url: string, body: unknown): Promise<{ ok: boolean; status: number; data: any }> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  let data: any = {};
  try {
    data = await res.json();
  } catch {
    data = { error: `Erro no servidor (${res.status}).` };
  }
  return { ok: res.ok, status: res.status, data };
}

const inputCls =
  "w-full h-11 bg-black/25 border border-line rounded-xl px-3 text-base sm:text-sm text-white outline-none focus:border-lime transition";
const btnCls =
  "w-full h-12 bg-[#00FF41] text-black font-extrabold rounded-xl text-xs hover:bg-lime transition uppercase tracking-wider font-mono disabled:opacity-35 disabled:cursor-not-allowed active:scale-[0.98]";

export default function ForgotPassword({ initialEmail = "", onBack }: ForgotPasswordProps) {
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState(initialEmail);
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [resetToken, setResetToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [codeLocked, setCodeLocked] = useState(false);
  const codeRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const code = digits.join("");

  const requestCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError("");
    const clean = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setError("Digite um e-mail válido.");
      return;
    }
    setLoading(true);
    try {
      const { ok, data } = await postJson("/api/auth/forgot-password", { email: clean });
      if (ok) {
        setEmail(clean);
        setDigits(["", "", "", "", "", ""]);
        setCodeLocked(false);
        setCooldown(data.retryAfter || 60);
        setStep("code");
        setTimeout(() => codeRefs.current[0]?.focus(), 80);
      } else {
        if (data.retryAfter) {
          setCooldown(data.retryAfter);
          if (step === "email") setStep("code");
        }
        setError(data.error || "Não foi possível enviar o código.");
      }
    } catch {
      setError("Erro de conexão. Tente de novo.");
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async (value = code) => {
    if (value.length !== 6 || loading) return;
    setError("");
    setLoading(true);
    try {
      const { ok, data } = await postJson("/api/auth/verify-reset-code", { email, code: value });
      if (ok) {
        setResetToken(data.resetToken);
        setStep("password");
      } else {
        setError(data.error || "Código incorreto.");
        setDigits(["", "", "", "", "", ""]);
        if (data.locked || data.expired) {
          setCodeLocked(true);
          setCooldown(0);
        } else {
          setTimeout(() => codeRefs.current[0]?.focus(), 50);
        }
      }
    } catch {
      setError("Erro de conexão. Tente de novo.");
    } finally {
      setLoading(false);
    }
  };

  const setDigit = (i: number, raw: string) => {
    const v = raw.replace(/\D/g, "").slice(-1);
    const next = [...digits];
    next[i] = v;
    setDigits(next);
    setError("");
    if (v && i < 5) codeRefs.current[i + 1]?.focus();
    if (next.join("").length === 6) verifyCode(next.join(""));
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const next = pasted.split("").concat(Array(6).fill("")).slice(0, 6);
    setDigits(next);
    codeRefs.current[Math.min(pasted.length, 5)]?.focus();
    if (pasted.length === 6) verifyCode(pasted);
  };

  const pwdCheck = checkPasswordStrength(password);
  const matches = confirm.length > 0 && confirm === password;

  const savePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!pwdCheck.isValid || !pwdCheck.hasMinLength) {
      setError("A senha ainda não cumpre todas as regras.");
      return;
    }
    if (!matches) {
      setError("As senhas não coincidem.");
      return;
    }
    setLoading(true);
    try {
      const { ok, data } = await postJson("/api/auth/reset-password", { resetToken, password });
      if (ok) {
        setStep("done");
      } else {
        setError(data.error || "Erro ao salvar a nova senha.");
        if (data.expired) {
          setTimeout(() => {
            setStep("email");
            setPassword("");
            setConfirm("");
          }, 1800);
        }
      }
    } catch {
      setError("Erro de conexão. Tente de novo.");
    } finally {
      setLoading(false);
    }
  };

  const stepIndex = step === "email" ? 1 : step === "code" ? 2 : 3;

  const BackButton = ({ label, onClick }: { label: string; onClick: () => void }) => (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-1 text-muted hover:text-white text-xs min-h-11 -mt-2 mb-2 transition"
    >
      <ChevronLeft className="w-4 h-4" /> {label}
    </button>
  );

  const Header = ({ tag, title, sub }: { tag: string; title: string; sub?: React.ReactNode }) => (
    <div className="border-b border-line pb-3 mb-5 text-center">
      <span className="text-muted text-[10px] font-mono uppercase tracking-widest">{tag}</span>
      <h2 className="text-lg font-serif italic text-white font-bold mt-1">{title}</h2>
      {sub && <p className="text-muted text-xs mt-1.5 leading-relaxed">{sub}</p>}
    </div>
  );

  const Dots = () =>
    step === "done" ? null : (
      <div className="flex gap-1.5 justify-center mb-4">
        {[1, 2, 3].map((i) => (
          <span key={i} className={`h-1 w-6 rounded-full ${i <= stepIndex ? "bg-[#00FF41]" : "bg-white/10"}`} />
        ))}
      </div>
    );

  const ErrorLine = () => <p className="text-[#FF3E3E] text-xs min-h-[18px] -mt-1 mb-2">{error}</p>;

  return (
    <div className="animate-fade text-left">
      {step === "email" && (
        <>
          <BackButton label="Voltar ao login" onClick={() => onBack(email)} />
          <Dots />
          <Header tag="RECUPERAR ACESSO" title="Esqueceu a senha?" sub="Digite o e-mail da sua conta. Vamos te mandar um código de 6 dígitos." />
          <form onSubmit={requestCode} className="space-y-3">
            <div>
              <label className="text-[10px] font-bold text-muted block mb-1">E-mail</label>
              <input
                type="email"
                autoComplete="email"
                autoFocus
                placeholder="voce@email.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError("");
                }}
                className={inputCls}
              />
            </div>
            <ErrorLine />
            <button type="submit" disabled={loading} className={btnCls}>
              {loading ? "Enviando…" : "Enviar código"}
            </button>
          </form>
        </>
      )}

      {step === "code" && (
        <>
          <BackButton
            label="Trocar e-mail"
            onClick={() => {
              setStep("email");
              setError("");
            }}
          />
          <Dots />
          <Header
            tag="VERIFICAÇÃO"
            title="Confira seu e-mail."
            sub={
              <>
                Se existir uma conta com <b className="text-white font-medium break-all">{email}</b>, o código chega em instantes. Olhe também o spam.
              </>
            }
          />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              verifyCode();
            }}
          >
            <div className="grid grid-cols-6 gap-2 mb-3" onPaste={handlePaste}>
              {digits.map((d, i) => (
                <input
                  key={i}
                  ref={(el) => {
                    codeRefs.current[i] = el;
                  }}
                  inputMode="numeric"
                  autoComplete={i === 0 ? "one-time-code" : "off"}
                  maxLength={1}
                  aria-label={`Dígito ${i + 1}`}
                  value={d}
                  disabled={codeLocked}
                  onChange={(e) => setDigit(i, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Backspace" && !digits[i] && i > 0) {
                      codeRefs.current[i - 1]?.focus();
                    }
                  }}
                  className={`h-14 w-full min-w-0 text-center bg-black/30 border rounded-xl text-[#00FF41] font-mono font-extrabold text-xl outline-none focus:border-[#00FF41] focus:ring-2 focus:ring-[#00FF41]/20 disabled:opacity-40 ${
                    error ? "border-[#FF3E3E]" : "border-line"
                  }`}
                />
              ))}
            </div>
            <ErrorLine />
            <div className="flex flex-wrap justify-between items-center gap-1 text-xs text-muted mb-3">
              <span>Válido por 15 min</span>
              <button
                type="button"
                onClick={() => requestCode()}
                disabled={cooldown > 0 || loading}
                className="text-lime font-bold font-mono text-[11px] min-h-11 px-1 disabled:text-muted"
              >
                {cooldown > 0 ? `Reenviar em ${cooldown}s` : "Reenviar código"}
              </button>
            </div>
            <button type="submit" disabled={code.length < 6 || loading || codeLocked} className={btnCls}>
              {loading ? "Verificando…" : "Confirmar código"}
            </button>
          </form>
        </>
      )}

      {step === "password" && (
        <>
          <Dots />
          <Header tag="NOVA SENHA" title="Crie sua nova senha." sub="Ela substitui a antiga em todos os aparelhos." />
          <form onSubmit={savePassword} className="space-y-3">
            <div>
              <label className="text-[10px] font-bold text-muted block mb-1">Nova senha</label>
              <div className="relative">
                <input
                  type={showPass ? "text" : "password"}
                  autoComplete="new-password"
                  autoFocus
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError("");
                  }}
                  className={`${inputCls} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute right-0 top-0 h-11 w-11 flex items-center justify-center text-muted hover:text-white"
                  title={showPass ? "Ocultar senha" : "Mostrar senha"}
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <PasswordStrengthIndicator password={password} />
            </div>
            <div>
              <label className="text-[10px] font-bold text-muted block mb-1">Confirmar senha</label>
              <input
                type={showPass ? "text" : "password"}
                autoComplete="new-password"
                placeholder="••••••••"
                value={confirm}
                onChange={(e) => {
                  setConfirm(e.target.value);
                  setError("");
                }}
                className={`${inputCls} ${confirm && !matches ? "border-[#FF3E3E]" : ""}`}
              />
              {confirm && !matches && <p className="text-[#FF3E3E] text-xs mt-1">As senhas não coincidem.</p>}
            </div>
            <ErrorLine />
            <button type="submit" disabled={loading || !pwdCheck.isValid || !pwdCheck.hasMinLength || !matches} className={btnCls}>
              {loading ? "Salvando…" : "Salvar nova senha"}
            </button>
          </form>
        </>
      )}

      {step === "done" && (
        <div className="text-center">
          <div className="w-20 h-20 mx-auto mb-4 rounded-full border-2 border-[#00FF41] flex items-center justify-center shadow-[0_0_30px_rgba(0,255,65,0.25)]">
            <Check className="w-9 h-9 text-[#00FF41]" />
          </div>
          <Header tag="TUDO CERTO" title="Senha redefinida." sub="Agora é só entrar com a nova senha." />
          <p className="text-xs text-muted bg-white/[0.03] border border-line rounded-xl px-3 py-2.5 mb-4">
            Por segurança, outros aparelhos conectados vão pedir login de novo.
          </p>
          <button type="button" onClick={() => onBack(email)} className={btnCls}>
            Ir para o login
          </button>
        </div>
      )}
    </div>
  );
}
