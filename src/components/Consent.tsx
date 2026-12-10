import React, { useState } from "react";
import { X } from "lucide-react";

export function PolicyModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[80] bg-black/80 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div className="w-full sm:max-w-md bg-[#111] border border-line p-5 max-h-[90vh] overflow-y-auto animate-fade" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Política de privacidade">
        <div className="flex justify-between items-center mb-3">
          <h3 className="text-lg font-black italic uppercase text-white">Termos e privacidade</h3>
          <button onClick={onClose} className="w-11 h-11 flex items-center justify-center text-white" aria-label="Fechar">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="space-y-3 text-sm text-[#cfcfcf] leading-relaxed">
          <p><b className="text-white">O que guardamos:</b> nome, e-mail, data de nascimento, altura, treinos, refeições, peso, lembretes, check-ins, folgas e faltas.</p>
          <p><b className="text-white">Para quê:</b> só para o app funcionar e mostrar sua evolução. Não vendemos nem compartilhamos seus dados.</p>
          <p><b className="text-white">Senha:</b> guardada criptografada. Ninguém consegue ver.</p>
          <p><b className="text-white">No seu aparelho:</b> guardamos só o necessário para manter você conectado. Sem cookies de propaganda.</p>
          <p><b className="text-white">E-mails:</b> só com sua autorização, entre 9h e 18h. Todo e-mail tem um link para cancelar, e dá para desligar no perfil.</p>
          <p><b className="text-white">Uso do app:</b> as informações de saúde são para acompanhamento pessoal e não substituem orientação de médico, nutricionista ou educador físico.</p>
          <p><b className="text-white">Seus direitos (LGPD):</b> ver, corrigir, baixar ou apagar seus dados. No perfil você baixa tudo ou exclui a conta.</p>
        </div>
        <button onClick={onClose} className="w-full min-h-12 mt-5 bg-[#00FF41] text-black font-mono font-extrabold text-xs uppercase tracking-wider">
          Fechar
        </button>
      </div>
    </div>
  );
}

/** Contas antigas (ou termos novos): aceite obrigatório antes de usar o app */
export function TermsModal({
  name,
  onAccept,
  onLogout,
  onOpenPolicy
}: {
  name: string;
  onAccept: (emailOptIn: boolean) => Promise<void>;
  onLogout: () => void;
  onOpenPolicy: () => void;
}) {
  const [terms, setTerms] = useState(false);
  const [mail, setMail] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!terms) return setErr("Para continuar usando o PULSO, aceite os termos.");
    setBusy(true);
    try {
      await onAccept(mail);
    } catch (e: any) {
      setErr(e?.message || "Erro ao salvar. Tente de novo.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="fixed inset-0 z-[70] bg-black/85 flex items-end sm:items-center justify-center">
      <div className="w-full sm:max-w-md bg-[#111] border border-line p-5 animate-fade" role="dialog" aria-modal="true" aria-label="Termos atualizados">
        <h3 className="text-lg font-black italic uppercase text-white">Atualizamos nossos termos</h3>
        <p className="text-sm text-muted mt-2">
          Olá, {name.split(" ")[0] || "atleta"}! O PULSO ganhou novidades e agora tem Termos de uso e Política de privacidade. Para continuar, é só confirmar:
        </p>
        <ConsentChecks terms={terms} mail={mail} onTerms={setTerms} onMail={setMail} onOpenPolicy={onOpenPolicy} />
        <p className="text-[#FF3E3E] text-xs min-h-[18px]">{err}</p>
        <button onClick={submit} disabled={busy} className="w-full min-h-12 bg-[#00FF41] text-black font-mono font-extrabold text-xs uppercase tracking-wider disabled:opacity-50">
          {busy ? "Salvando…" : "Continuar"}
        </button>
        <button onClick={onLogout} className="w-full min-h-11 text-muted font-mono text-[11px] font-bold underline mt-1">
          Não concordo — sair da conta
        </button>
      </div>
    </div>
  );
}

export function ConsentChecks({
  terms,
  mail,
  onTerms,
  onMail,
  onOpenPolicy
}: {
  terms: boolean;
  mail: boolean;
  onTerms: (v: boolean) => void;
  onMail: (v: boolean) => void;
  onOpenPolicy: () => void;
}) {
  return (
    <div className="space-y-1 my-3 text-left">
      <label className="flex gap-3 items-start py-2 text-[13px] text-[#cfcfcf] cursor-pointer">
        <input type="checkbox" checked={terms} onChange={(e) => onTerms(e.target.checked)} className="w-5 h-5 flex-none accent-[#00FF41] mt-0.5" />
        <span>
          Li e aceito os{" "}
          <button type="button" onClick={onOpenPolicy} className="text-[#00FF41] underline">
            Termos de uso e a Política de privacidade
          </button>
          . <b className="text-white">(obrigatório)</b>
        </span>
      </label>
      <label className="flex gap-3 items-start py-2 text-[13px] text-[#cfcfcf] cursor-pointer">
        <input type="checkbox" checked={mail} onChange={(e) => onMail(e.target.checked)} className="w-5 h-5 flex-none accent-[#00FF41] mt-0.5" />
        <span>
          Quero receber lembretes de treino por e-mail. Posso cancelar quando quiser. <b className="text-muted">(opcional)</b>
        </span>
      </label>
    </div>
  );
}

export function PrivacyBanner({ onOk, onOpenPolicy }: { onOk: () => void; onOpenPolicy: () => void }) {
  return (
    <div className="fixed left-3 right-3 bottom-3 z-[65] max-w-lg mx-auto bg-[#161616] border border-line p-4 shadow-2xl animate-fade" role="dialog" aria-label="Aviso de privacidade">
      <b className="block text-white text-sm uppercase mb-1">Sua privacidade</b>
      <p className="text-[13px] text-[#cfcfcf] mb-3">
        O PULSO guarda no seu aparelho só o necessário para manter você conectado. Não usamos cookies de propaganda nem vendemos seus dados.{" "}
        <button type="button" onClick={onOpenPolicy} className="text-[#00FF41] underline">
          Política de privacidade
        </button>
      </p>
      <button onClick={onOk} className="w-full min-h-11 bg-[#00FF41] text-black font-mono font-extrabold text-xs uppercase tracking-wider">
        Entendi
      </button>
    </div>
  );
}
