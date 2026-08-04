export interface PasswordValidationResult {
  hasTwoNumbers: boolean;
  hasSpecialChar: boolean;
  notBirthDate: boolean;
  hasMinLength: boolean;
  isValid: boolean;
  score: number;
  label: "Muito Fraca" | "Fraca" | "Média" | "Forte" | "Excelente";
  color: string;
}

export function checkPasswordStrength(password: string, birthDateStr?: string): PasswordValidationResult {
  if (!password) {
    return {
      hasTwoNumbers: false,
      hasSpecialChar: false,
      notBirthDate: true,
      hasMinLength: false,
      isValid: false,
      score: 0,
      label: "Muito Fraca",
      color: "text-red-500 bg-red-500"
    };
  }

  const numbersCount = (password.match(/\d/g) || []).length;
  const hasTwoNumbers = numbersCount >= 2;
  const hasSpecialChar = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(password);
  const hasMinLength = password.length >= 6;

  let notBirthDate = true;
  if (birthDateStr) {
    const cleanBD = birthDateStr.replace(/\D/g, ""); // e.g. "19950825"
    if (cleanBD.length >= 4) {
      const year = cleanBD.substring(0, 4); // "1995"
      const monthDay = cleanBD.length >= 8 ? cleanBD.substring(4, 8) : ""; // "0825" or "08"
      const dayMonth = cleanBD.length >= 8 ? cleanBD.substring(6, 8) + cleanBD.substring(4, 6) : ""; // "2508"
      const formattedBD = birthDateStr.toLowerCase(); // "1995-08-25"
      const lowerPass = password.toLowerCase();

      if (
        (year && lowerPass.includes(year)) ||
        (cleanBD && lowerPass.includes(cleanBD)) ||
        (monthDay && monthDay.length === 4 && lowerPass.includes(monthDay)) ||
        (dayMonth && dayMonth.length === 4 && lowerPass.includes(dayMonth)) ||
        lowerPass.includes(formattedBD)
      ) {
        notBirthDate = false;
      }
    }
  }

  const isValid = hasTwoNumbers && hasSpecialChar && notBirthDate;

  let score = 0;
  if (password.length > 0) score += 10;
  if (hasMinLength) score += 20;
  if (hasTwoNumbers) score += 30;
  if (hasSpecialChar) score += 30;
  if (notBirthDate) score += 10;
  if (score > 100) score = 100;

  let label: "Muito Fraca" | "Fraca" | "Média" | "Forte" | "Excelente" = "Muito Fraca";
  let color = "text-red-500 bg-red-500";

  if (!isValid) {
    if (score < 40) {
      label = "Muito Fraca";
      color = "text-red-500 bg-red-500";
    } else {
      label = "Fraca";
      color = "text-orange-500 bg-orange-500";
    }
  } else {
    if (score < 75) {
      label = "Média";
      color = "text-yellow-400 bg-yellow-400";
    } else if (score < 90) {
      label = "Forte";
      color = "text-[#00FF41] bg-[#00FF41]";
    } else {
      label = "Excelente";
      color = "text-[#00FF41] bg-[#00FF41]";
    }
  }

  return {
    hasTwoNumbers,
    hasSpecialChar,
    notBirthDate,
    hasMinLength,
    isValid,
    score,
    label,
    color
  };
}
