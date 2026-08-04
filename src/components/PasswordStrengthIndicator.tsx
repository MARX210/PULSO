import React from "react";
import { Check, X, ShieldAlert, ShieldCheck } from "lucide-react";
import { checkPasswordStrength } from "../lib/passwordUtils";

interface PasswordStrengthIndicatorProps {
  password: string;
  birthDate?: string;
  showDetails?: boolean;
}

export default function PasswordStrengthIndicator({
  password,
  birthDate,
  showDetails = true
}: PasswordStrengthIndicatorProps) {
  if (!password) return null;

  const strength = checkPasswordStrength(password, birthDate);

  return (
    <div className="space-y-2 mt-2 p-3 bg-black/40 border border-line rounded-xl text-left animate-fade">
      {/* Strength Bar & Label */}
      <div className="flex justify-between items-center text-[10px] font-mono uppercase">
        <span className="text-muted flex items-center gap-1.5 font-bold">
          {strength.isValid ? (
            <ShieldCheck className="w-3.5 h-3.5 text-[#00FF41]" />
          ) : (
            <ShieldAlert className="w-3.5 h-3.5 text-orange-400" />
          )}
          Nível de Senha:
        </span>
        <span className={`font-black ${strength.color.split(" ")[0]}`}>
          {strength.label} ({strength.score}%)
        </span>
      </div>

      {/* Progress Bar */}
      <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
        <div
          className={`h-full transition-all duration-300 ${strength.color.split(" ")[1]}`}
          style={{ width: `${Math.max(5, strength.score)}%` }}
        />
      </div>

      {/* Rules Checklist */}
      {showDetails && (
        <div className="grid grid-cols-1 gap-1 pt-1 text-[10px] font-mono">
          <div className={`flex items-center gap-1.5 ${strength.hasTwoNumbers ? "text-[#00FF41]" : "text-red-400"}`}>
            {strength.hasTwoNumbers ? <Check className="w-3 h-3 text-[#00FF41]" /> : <X className="w-3 h-3 text-red-400" />}
            <span>Ao menos 2 números (ex: 12, 84)</span>
          </div>

          <div className={`flex items-center gap-1.5 ${strength.hasSpecialChar ? "text-[#00FF41]" : "text-red-400"}`}>
            {strength.hasSpecialChar ? <Check className="w-3 h-3 text-[#00FF41]" /> : <X className="w-3 h-3 text-red-400" />}
            <span>Ao menos 1 caractere especial (!@#$%...)</span>
          </div>

          <div className={`flex items-center gap-1.5 ${strength.notBirthDate ? "text-[#00FF41]" : "text-red-400"}`}>
            {strength.notBirthDate ? <Check className="w-3 h-3 text-[#00FF41]" /> : <X className="w-3 h-3 text-red-400" />}
            <span>Não conter sua data de nascimento ou ano</span>
          </div>
        </div>
      )}
    </div>
  );
}
