import React, { useState } from "react";
import { User, Calendar, Lock, Scale, Activity, Shield, Check, Key, Eye, EyeOff, LogOut, Trash2, AlertTriangle } from "lucide-react";
import PasswordStrengthIndicator from "./PasswordStrengthIndicator";
import { checkPasswordStrength } from "../lib/passwordUtils";

interface ProfileViewProps {
  profileName: string;
  profileEmail: string;
  profileBirthDate: string;
  profileHeight: number;
  currentWeight: number;
  onUpdateProfile: (name: string, email: string, birthDate: string, height: number) => Promise<boolean> | void;
  onLogout: () => void;
  onDeleteAccount: () => void;
  toast: (text: string) => void;
  emailOptIn: boolean;
  onToggleEmails: (on: boolean) => void;
  termsAcceptedAt: string | null;
  onOpenPolicy: () => void;
  onPasswordChanged: (data: any) => void;
}

export default function ProfileView({
  profileName,
  profileEmail,
  profileBirthDate,
  profileHeight,
  currentWeight,
  onUpdateProfile,
  onLogout,
  onDeleteAccount,
  toast,
  emailOptIn,
  onToggleEmails,
  termsAcceptedAt,
  onOpenPolicy,
  onPasswordChanged
}: ProfileViewProps) {
  // Troca de senha em 2 passos (senha atual → código no e-mail)
  const [pwStep, setPwStep] = useState<"form" | "code">("form");
  const [pwCode, setPwCode] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwErr, setPwErr] = useState("");
  const [exporting, setExporting] = useState(false);
  // Local form states
  const [nameInput, setNameInput] = useState(profileName);
  const [emailInput, setEmailInput] = useState(profileEmail);
  const [birthDateInput, setBirthDateInput] = useState(profileBirthDate);
  const [heightInput, setHeightInput] = useState(profileHeight.toString());
  
  // Password change states
  const [showPasswordSection, setShowPasswordSection] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPass, setShowPass] = useState(false);

  // Delete account confirmation modal state
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  // Calculate age based on birth date (relative to today)
  const calculateAge = (birthDateStr: string): number => {
    if (!birthDateStr) return 30;
    const [by, bm, bd] = birthDateStr.slice(0, 10).split("-").map(Number);
    const birthDate = new Date(by, (bm || 1) - 1, bd || 1);
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    return age;
  };

  const age = calculateAge(birthDateInput);

  // Calculate age-adjusted IMC (BMI)
  const calculateIMCInfo = () => {
    const heightCm = parseFloat(heightInput);
    if (!currentWeight || !heightCm || isNaN(heightCm) || heightCm <= 0) {
      return null;
    }
    const heightM = heightCm / 100;
    const imc = currentWeight / (heightM * heightM);
    
    let classification = "";
    let color = "";
    let idealRangeText = "";
    let minIdealWeight = 0;
    let maxIdealWeight = 0;

    // Classification based on Age
    if (age >= 60) {
      // Elderly thresholds (Sabanis / Lipschitz classification)
      minIdealWeight = 22 * heightM * heightM;
      maxIdealWeight = 27 * heightM * heightM;
      idealRangeText = "22.0 a 27.0 kg/m²";
      
      if (imc < 22.0) {
        classification = "Abaixo do peso (Critério Idoso)";
        color = "text-yellow-400";
      } else if (imc <= 27.0) {
        classification = "Peso adequado / Normal (Critério Idoso)";
        color = "text-[#00FF41]";
      } else if (imc <= 32.0) {
        classification = "Sobrepeso (Critério Idoso)";
        color = "text-yellow-400";
      } else {
        classification = "Obesidade (Critério Idoso)";
        color = "text-red-500";
      }
    } else if (age < 18) {
      // Underage thresholds (simplified pediatric/youth scale)
      minIdealWeight = 16.5 * heightM * heightM;
      maxIdealWeight = 24.0 * heightM * heightM;
      idealRangeText = "16.5 a 24.0 kg/m²";

      if (imc < 16.5) {
        classification = "Abaixo do peso (Critério Jovem)";
        color = "text-yellow-400";
      } else if (imc <= 24.0) {
        classification = "Peso saudável (Critério Jovem)";
        color = "text-[#00FF41]";
      } else if (imc <= 28.0) {
        classification = "Sobrepeso (Critério Jovem)";
        color = "text-yellow-400";
      } else {
        classification = "Obesidade (Critério Jovem)";
        color = "text-red-500";
      }
    } else {
      // Standard Adult thresholds
      minIdealWeight = 18.5 * heightM * heightM;
      maxIdealWeight = 24.9 * heightM * heightM;
      idealRangeText = "18.5 a 24.9 kg/m²";

      if (imc < 18.5) {
        classification = "Abaixo do peso";
        color = "text-yellow-400";
      } else if (imc < 25.0) {
        classification = "Peso normal / Saudável";
        color = "text-[#00FF41]";
      } else if (imc < 30.0) {
        classification = "Sobrepeso";
        color = "text-yellow-400";
      } else {
        classification = "Obesidade";
        color = "text-red-500";
      }
    }

    return {
      imc: imc.toFixed(1),
      classification,
      color,
      idealRangeText,
      minWeight: minIdealWeight.toFixed(1),
      maxWeight: maxIdealWeight.toFixed(1),
      current: imc
    };
  };

  const imcInfo = calculateIMCInfo();

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!nameInput.trim()) {
      toast("O nome não pode estar em branco.");
      return;
    }
    if (!emailInput.trim() || !emailInput.includes("@")) {
      toast("Insira um endereço de e-mail válido.");
      return;
    }
    const heightVal = parseFloat(heightInput);
    if (isNaN(heightVal) || heightVal < 50 || heightVal > 250) {
      toast("Insira uma altura válida entre 50cm e 250cm.");
      return;
    }

    await onUpdateProfile(nameInput, profileEmail, birthDateInput, heightVal);
  };

  const requestPasswordCode = async () => {
    setPwErr("");
    if (!currentPassword) return setPwErr("Digite sua senha atual.");
    if (newPassword.length < 6) return setPwErr("A nova senha deve ter pelo menos 6 caracteres.");
    if (newPassword !== confirmPassword) return setPwErr("As senhas digitadas não coincidem.");
    const pwdCheck = checkPasswordStrength(newPassword, birthDateInput);
    if (!pwdCheck.isValid) return setPwErr("A nova senha precisa de 2 números, 1 caractere especial e não pode ter sua data de nascimento.");
    setPwBusy(true);
    try {
      const res = await fetch("/api/users/password/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setPwErr(data.error || "Não foi possível enviar o código.");
      setPwStep("code");
      setPwCode("");
      toast(`Enviamos um código para ${profileEmail}.`);
    } catch {
      setPwErr("Erro de conexão. Tente de novo.");
    } finally {
      setPwBusy(false);
    }
  };

  const confirmPasswordCode = async () => {
    setPwErr("");
    if (!/^\d{6}$/.test(pwCode)) return setPwErr("Digite os 6 dígitos do código.");
    setPwBusy(true);
    try {
      const res = await fetch("/api/users/password/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: pwCode })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPwErr(data.error || "Código incorreto.");
        if (data.expired) setPwStep("form");
        return;
      }
      onPasswordChanged(data);
      setPwStep("form");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwCode("");
      setShowPasswordSection(false);
    } catch {
      setPwErr("Erro de conexão. Tente de novo.");
    } finally {
      setPwBusy(false);
    }
  };

  const exportData = async () => {
    setExporting(true);
    try {
      const res = await fetch("/api/users/export");
      if (!res.ok) throw new Error();
      const blob = new Blob([JSON.stringify(await res.json(), null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "meus-dados-pulso.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast("Arquivo com seus dados baixado.");
    } catch {
      toast("Não foi possível baixar seus dados agora.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6 view-animate max-w-5xl mx-auto">
      {/* HEADER SECTION */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-line/20 pb-4">
        <div>
          <div className="font-mono text-[10px] text-[#00FF41] tracking-widest uppercase font-bold">CONFIGURAÇÕES DE CONTA</div>
          <h1 className="text-4xl md:text-5xl lg:text-6xl font-sans font-black uppercase italic tracking-tighter text-white mt-1">Meu Perfil</h1>
          <p className="text-muted text-xs uppercase font-mono mt-2">Gerencie suas informações cadastrais, senha e consulte seu diagnóstico corporal ajustado por idade.</p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="self-start md:self-center font-mono text-[10px] font-black uppercase tracking-widest px-4 py-2.5 border-2 border-red-500/40 text-red-500 bg-red-500/5 hover:bg-red-500 hover:text-white transition-all duration-200 flex items-center gap-2 rounded-none cursor-pointer focus:outline-none focus:ring-1 focus:ring-red-500 select-none shrink-0"
          title="Sair da Conta"
        >
          <LogOut className="w-4 h-4 text-red-500 hover:text-white" /> Sair da Conta
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT COLUMN: EDIT PROFILE FORM */}
        <div className="lg:col-span-7">
          <form onSubmit={handleFormSubmit} className="glass p-6 rounded-none space-y-6 border-2 border-white/12">
            <div className="flex justify-between items-center border-b border-line pb-3">
              <h2 className="text-white font-black uppercase italic tracking-wider text-sm flex items-center gap-2">
                <User className="w-4 h-4 text-[#00FF41]" /> Dados Cadastrais
              </h2>
              <span className="font-mono text-[9px] text-[#00FF41] bg-[#00FF41]/10 px-2.5 py-1 border border-[#00FF41]/20 font-bold uppercase">
                ATIVO
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* NOME */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-mono text-muted uppercase block">Nome Completo</label>
                <input 
                  type="text" 
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="w-full bg-[#111111] border border-line rounded-none px-3 py-2.5 text-xs text-white outline-none focus:border-[#00FF41] font-sans"
                  required
                />
              </div>

              {/* E-MAIL */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-mono text-muted uppercase block">Endereço de E-mail</label>
                <input 
                  type="email" 
                  value={emailInput}
                  readOnly
                  title="O e-mail é o login da conta e não pode ser alterado aqui."
                  className="w-full bg-[#0b0b0b] border border-line rounded-none px-3 py-2.5 text-xs text-muted outline-none font-mono cursor-not-allowed"
                />
              </div>

              {/* DATA DE NASCIMENTO */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-mono text-muted uppercase block flex justify-between">
                  <span>Data de Nascimento</span>
                  <span className="text-[#00FF41] lowercase font-normal">{age} anos calculados</span>
                </label>
                <input 
                  type="date" 
                  value={birthDateInput}
                  onChange={(e) => setBirthDateInput(e.target.value)}
                  className="w-full bg-[#111111] border border-line rounded-none px-3 py-2.5 text-xs text-white outline-none focus:border-[#00FF41] font-mono"
                  required
                />
              </div>

              {/* ALTURA */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-mono text-muted uppercase block">Altura (cm)</label>
                <input 
                  type="number" 
                  min="50" 
                  max="250"
                  value={heightInput}
                  onChange={(e) => setHeightInput(e.target.value)}
                  placeholder="Ex: 175"
                  className="w-full bg-[#111111] border border-line rounded-none px-3 py-2.5 text-xs text-white outline-none focus:border-[#00FF41] font-mono"
                  required
                />
              </div>
            </div>

            {/* PASSWORD TOGGLE SECTION */}
            <div className="border-t border-line/30 pt-4 space-y-4">
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="text-white font-bold text-xs uppercase font-sans">Segurança da Conta</h3>
                  <p className="text-[10px] text-muted uppercase font-mono mt-0.5">Confirmação por código no seu e-mail</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPasswordSection(!showPasswordSection)}
                  className={`text-[9px] font-mono uppercase px-2.5 py-1.5 border font-bold transition-all duration-200 ${
                    showPasswordSection 
                      ? "bg-red-600/10 border-red-500 text-red-500 hover:bg-red-600 hover:text-white" 
                      : "bg-[#00FF41]/10 border-[#00FF41]/20 text-[#00FF41] hover:bg-[#00FF41] hover:text-black"
                  }`}
                >
                  {showPasswordSection ? "[ Cancelar Alteração ]" : "[ Alterar Senha ]"}
                </button>
              </div>

              {showPasswordSection && (
                <div className="p-4 bg-white/[0.01] border border-line animate-fade space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-mono text-muted uppercase block">Senha Atual</label>
                    <input
                      type={showPass ? "text" : "password"}
                      placeholder="Digite sua senha atual"
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="w-full bg-[#111111] border border-line rounded-none px-3 py-2.5 text-xs text-white outline-none focus:border-[#00FF41] font-mono"
                      required={showPasswordSection}
                    />
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5 relative">
                      <label className="text-[10px] font-mono text-muted uppercase block">Nova Senha</label>
                      <div className="relative">
                        <input 
                          type={showPass ? "text" : "password"} 
                          placeholder="Digite sua nova senha"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          className="w-full bg-[#111111] border border-line rounded-none px-3 py-2.5 text-xs text-white outline-none focus:border-[#00FF41] pr-10 font-mono"
                          required={showPasswordSection}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPass(!showPass)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-white transition cursor-pointer p-1"
                          title={showPass ? "Ocultar senha" : "Mostrar senha"}
                        >
                          {showPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5 relative">
                      <label className="text-[10px] font-mono text-muted uppercase block">Confirmar Nova Senha</label>
                      <div className="relative">
                        <input 
                          type={showPass ? "text" : "password"} 
                          placeholder="Repita a nova senha"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className="w-full bg-[#111111] border border-line rounded-none px-3 py-2.5 text-xs text-white outline-none focus:border-[#00FF41] pr-10 font-mono"
                          required={showPasswordSection}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPass(!showPass)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-white transition cursor-pointer p-1"
                          title={showPass ? "Ocultar senha" : "Mostrar senha"}
                        >
                          {showPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  <PasswordStrengthIndicator password={newPassword} birthDate={birthDateInput} />

                  {pwStep === "code" && (
                    <div className="border border-[#00FF41]/40 bg-[#00FF41]/5 p-3 space-y-2">
                      <p className="text-xs text-[#cfcfcf]">
                        Enviamos um código de 6 dígitos para <b className="text-white">{profileEmail}</b>. A senha só muda depois que você confirmar.
                      </p>
                      <input
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        placeholder="000000"
                        value={pwCode}
                        onChange={(e) => setPwCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        className="w-full bg-[#111111] border border-line px-3 py-3 text-xl tracking-[0.5em] text-center text-[#00FF41] font-mono outline-none focus:border-[#00FF41]"
                      />
                    </div>
                  )}
                  {pwErr && <p className="text-[#FF3E3E] text-xs">{pwErr}</p>}
                  <button
                    type="button"
                    disabled={pwBusy}
                    onClick={pwStep === "form" ? requestPasswordCode : confirmPasswordCode}
                    className="w-full min-h-11 border border-[#00FF41]/50 text-[#00FF41] bg-[#00FF41]/10 font-mono text-[11px] font-bold uppercase disabled:opacity-50"
                  >
                    {pwBusy ? "Aguarde…" : pwStep === "form" ? "Enviar código de confirmação" : "Confirmar troca de senha"}
                  </button>
                  {pwStep === "code" && (
                    <button type="button" onClick={requestPasswordCode} disabled={pwBusy} className="w-full min-h-10 text-muted font-mono text-[11px] underline">
                      Reenviar código
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* SUBMIT BUTTON */}
            <button
              type="submit"
              className="w-full bg-[#00FF41] hover:bg-white text-black font-black uppercase italic py-3 rounded-none text-xs flex items-center justify-center gap-1.5 transition duration-200"
            >
              <Check className="w-4 h-4 stroke-[3]" /> SALVAR ALTERAÇÕES DO PERFIL
            </button>
          </form>

          {/* PRIVACIDADE E NOTIFICAÇÕES */}
          <div className="glass p-6 rounded-none border-2 border-white/12 mt-6 space-y-4">
            <div className="flex justify-between items-start border-b border-line pb-3">
              <div>
                <h2 className="text-white font-black uppercase italic tracking-wider text-sm flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[#00FF41]" /> Privacidade e notificações
                </h2>
                <p className="text-[10px] text-muted uppercase font-mono mt-0.5">Você decide o que autoriza</p>
              </div>
              <span className={`font-mono text-[9px] font-bold uppercase ${emailOptIn ? "text-[#00FF41]" : "text-muted"}`}>{emailOptIn ? "E-mails ligados" : "E-mails desligados"}</span>
            </div>
            <div className="border border-[#00FF41]/30 bg-[#00FF41]/5 p-3 text-[13px] text-[#cfcfcf] flex gap-2">
              <Check className="w-4 h-4 text-[#00FF41] flex-none mt-0.5" />
              <span>
                Termos de uso e Política de privacidade aceitos em{" "}
                <b className="text-white">{termsAcceptedAt ? new Date(termsAcceptedAt).toLocaleDateString("pt-BR") : "—"}</b>.{" "}
                <button type="button" onClick={onOpenPolicy} className="text-[#00FF41] font-mono text-[11px] font-bold uppercase">Ler a política</button>
              </span>
            </div>
            <div className="flex justify-between items-center gap-3 border-t border-line pt-4">
              <div>
                <b className="text-white text-sm block">Lembretes por e-mail</b>
                <small className="text-muted text-xs block mt-0.5">
                  Autorizo o PULSO a me avisar por e-mail quando eu ficar 2 dias sem marcar ou 7 dias sem aparecer. Os e-mails chegam entre 9h e 18h. Posso desligar quando quiser.
                </small>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={emailOptIn}
                aria-label="Lembretes por e-mail"
                onClick={() => onToggleEmails(!emailOptIn)}
                className={`relative w-[52px] h-[30px] rounded-full flex-none transition ${emailOptIn ? "bg-[#00FF41]" : "bg-[#333]"}`}
              >
                <span className={`absolute top-[3px] w-6 h-6 rounded-full transition-all ${emailOptIn ? "left-[25px] bg-black" : "left-[3px] bg-white"}`} />
              </button>
            </div>
            <div className="flex justify-between items-center gap-3 border-t border-line pt-4">
              <div>
                <b className="text-white text-sm block">Baixar meus dados</b>
                <small className="text-muted text-xs block mt-0.5">Tudo o que o PULSO guarda sobre você, num arquivo.</small>
              </div>
              <button type="button" onClick={exportData} disabled={exporting} className="min-h-11 px-4 border border-line text-white font-mono text-[11px] font-bold uppercase disabled:opacity-50">
                {exporting ? "…" : "Baixar"}
              </button>
            </div>
          </div>

          {/* DANGER ZONE / DELETE ACCOUNT */}
          <div className="glass p-6 rounded-none space-y-4 border-2 border-red-500/30 bg-red-950/10 mt-6 text-left">
            <div className="flex justify-between items-center border-b border-red-500/20 pb-3">
              <h2 className="text-red-400 font-black uppercase italic tracking-wider text-sm flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-500" /> Zona de Perigo
              </h2>
              <span className="font-mono text-[9px] text-red-400 bg-red-500/10 px-2.5 py-1 border border-red-500/20 font-bold uppercase">
                IRREVERSÍVEL
              </span>
            </div>

            <p className="text-muted text-xs font-mono uppercase leading-relaxed">
              Excluir a sua conta irá apagar permanentemente todas as suas informações, histórico de treinos, lembretes, metas e registros corporais. Você iniciará a aplicação do zero.
            </p>

            <button
              type="button"
              onClick={() => setShowDeleteModal(true)}
              className="w-full bg-red-600/20 hover:bg-red-600 text-red-400 hover:text-white font-black uppercase italic py-3 rounded-none text-xs flex items-center justify-center gap-2 border border-red-500/40 transition duration-200 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" /> EXCLUIR MINHA CONTA PERMANENTEMENTE
            </button>
          </div>
        </div>

        {/* RIGHT COLUMN: AGE-BASED DIAGNOSTIC CARD */}
        <div className="lg:col-span-5 space-y-6">
          <div className="glass p-6 rounded-none space-y-5 border-2 border-white/12">
            <h2 className="text-white font-black uppercase italic tracking-wider text-sm flex items-center gap-2 border-b border-line pb-3">
              <Activity className="w-4 h-4 text-[#00FF41]" /> Diagnóstico de IMC
            </h2>

            {imcInfo ? (
              <div className="space-y-5 font-mono">
                {/* BIG WEIGHT / IMC STATUS */}
                <div className="p-4 bg-black/40 border border-line/40 text-left overflow-hidden space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-line/10 pb-2">
                    <span className="text-[10px] text-muted uppercase block">Índice de Massa Corporal (IMC)</span>
                    <div className="bg-white/5 border border-line text-[8px] font-mono px-1.5 py-0.5 rounded-none text-muted uppercase self-start sm:self-auto shrink-0">
                      {age >= 60 ? "Faixa Idoso (60+)" : age < 18 ? "Faixa Jovem (<18)" : "Faixa Adulto (18-59)"}
                    </div>
                  </div>
                  
                  <div>
                    <div className="flex items-baseline gap-2">
                      <b className="text-4xl font-sans font-black italic text-white tracking-tighter">{imcInfo.imc}</b>
                      <span className="text-[10px] text-muted">kg/m²</span>
                    </div>
                    <p className={`text-xs font-bold uppercase mt-2 ${imcInfo.color} tracking-wide`}>
                      ● {imcInfo.classification}
                    </p>
                  </div>
                </div>

                {/* STATS BREAKDOWN */}
                <div className="space-y-3 text-xs">
                  <div className="flex justify-between items-center py-2 border-b border-white/5">
                    <span className="text-muted uppercase">Peso Atual</span>
                    <b className="text-white font-bold">{currentWeight ? `${currentWeight} kg` : "Não registrado"}</b>
                  </div>
                  <div className="flex justify-between items-center py-2 border-b border-white/5">
                    <span className="text-muted uppercase">Altura Indicada</span>
                    <b className="text-white font-bold">{heightInput} cm ({ (parseFloat(heightInput)/100).toFixed(2) } m)</b>
                  </div>
                  <div className="flex justify-between items-center py-2 border-b border-white/5">
                    <span className="text-muted uppercase">Idade Biológica</span>
                    <b className="text-white font-bold">{age} anos</b>
                  </div>
                  <div className="flex justify-between items-center py-2 border-b border-white/5">
                    <span className="text-muted uppercase">Faixa de IMC Ideal</span>
                    <b className="text-[#00FF41] font-bold">{imcInfo.idealRangeText}</b>
                  </div>
                  <div className="flex justify-between items-center py-2">
                    <span className="text-muted uppercase">Peso Recomendado</span>
                    <b className="text-white font-bold">{imcInfo.minWeight} a {imcInfo.maxWeight} kg</b>
                  </div>
                </div>

                {/* IDEAL WEIGHT COMPARISON ACTIONABLE ADVICE */}
                {(() => {
                  const wt = currentWeight;
                  const minWt = parseFloat(imcInfo.minWeight);
                  const maxWt = parseFloat(imcInfo.maxWeight);

                  if (wt < minWt) {
                    const diff = (minWt - wt).toFixed(1);
                    return (
                      <div className="p-4 bg-yellow-500/10 border border-yellow-500/25 text-left space-y-1 rounded-none text-xs">
                        <span className="text-yellow-400 font-bold uppercase block tracking-wider text-[10px]">Ajuste Recomendado</span>
                        <p className="text-white/90 leading-relaxed uppercase">
                          Para atingir o peso ideal saudável para a sua idade ({age} anos), recomenda-se ganhar pelo menos <b className="text-yellow-400">{diff} kg</b> com foco em massa magra e nutrição hipercalórica saudável.
                        </p>
                      </div>
                    );
                  } else if (wt > maxWt) {
                    const diff = (wt - maxWt).toFixed(1);
                    return (
                      <div className="p-4 bg-yellow-500/10 border border-yellow-500/25 text-left space-y-1 rounded-none text-xs">
                        <span className="text-yellow-400 font-bold uppercase block tracking-wider text-[10px]">Ajuste Recomendado</span>
                        <p className="text-white/90 leading-relaxed uppercase">
                          Para atingir o peso ideal saudável para a sua idade ({age} anos), recomenda-se eliminar cerca de <b className="text-yellow-400">{diff} kg</b> associando déficit calórico leve à atividade de fortalecimento muscular.
                        </p>
                      </div>
                    );
                  } else {
                    return (
                      <div className="p-4 bg-[#00FF41]/10 border border-[#00FF41]/25 text-left space-y-1 rounded-none text-xs">
                        <span className="text-[#00FF41] font-bold uppercase block tracking-wider text-[10px]">Parabéns!</span>
                        <p className="text-white/90 leading-relaxed uppercase">
                          Seu peso corporal de {wt} kg está perfeitamente situado na zona recomendada e saudável para os seus {age} anos de idade. Mantenha os seus hábitos e treinos ativos!
                        </p>
                      </div>
                    );
                  }
                })()}

                {/* SCIENTIFIC INFORMATION BOX */}
                <div className="p-3 bg-white/[0.01] border border-line text-[10px] leading-relaxed text-muted uppercase space-y-1.5 text-left font-sans">
                  <div className="flex items-center gap-1.5 text-white font-bold">
                    <Shield className="w-3.5 h-3.5 text-[#00FF41]" /> NOTA SOBRE IMC POR IDADE
                  </div>
                  <p>
                    O IMC de adultos tem parâmetros de corte convencionais (18.5 a 24.9), porém órgãos de saúde mundiais recomendam faixas maiores para idosos de 60 anos ou mais (22 a 27) para evitar riscos de fragilidade óssea e muscular, e limites dinâmicos para jovens em fase de desenvolvimento.
                  </p>
                </div>

              </div>
            ) : (
              <div className="p-8 text-center text-xs text-muted font-mono uppercase italic leading-relaxed">
                Por favor, registre pelo menos um peso no histórico e informe a sua altura para gerar o seu diagnóstico de IMC.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* DELETE ACCOUNT CONFIRMATION MODAL */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass p-6 max-w-md w-full border-2 border-red-500 space-y-5 bg-[#0D0D0D] text-left animate-fade shadow-2xl">
            <div className="flex items-center gap-3 border-b border-red-500/30 pb-3">
              <div className="p-2 bg-red-500/20 border border-red-500 text-red-500 shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-white font-black uppercase italic text-lg tracking-tight">Excluir Conta?</h3>
                <p className="text-red-400 text-[10px] font-mono uppercase">Atenção: Ação Irreversível!</p>
              </div>
            </div>

            <p className="text-xs text-white/90 font-mono uppercase leading-relaxed">
              Tem certeza que deseja excluir sua conta e todos os seus dados? Esta ação não pode ser desfeita e você será desconectado para iniciar do zero.
            </p>

            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="flex-1 bg-white/10 hover:bg-white/20 text-white font-bold uppercase italic text-xs py-3 rounded-none transition font-mono cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowDeleteModal(false);
                  onDeleteAccount();
                }}
                className="flex-1 bg-red-600 hover:bg-red-500 text-white font-black uppercase italic text-xs py-3 rounded-none transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" /> Sim, Excluir Tudo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
