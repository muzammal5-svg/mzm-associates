/** Phone number utilities that preserve country prefixes and local dialing formats. */

/** Strip visual separators while preserving digits and a leading country-code +. */
export function stripPhone(value: string): string {
  return value.trim().replace(/[^\d+]/g, "");
}

/** Remove visual separators without inferring or changing a country code. */
export function normalisePhone(value: string): string {
  return stripPhone(value);
}

/** Accept international and local formats with 7–18 digits and common separators. */
export function isValidPhone(value: string): boolean {
  const phone = value.trim();
  if (!phone || !/^\+?[\d\s().-]+$/.test(phone)) return false;

  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 18) return false;

  let parentheses = 0;
  for (const character of phone) {
    if (character === "(") parentheses += 1;
    if (character === ")") {
      parentheses -= 1;
      if (parentheses < 0) return false;
    }
  }
  return parentheses === 0;
}

/** Phone numbers are stored separator-free; display the value without country assumptions. */
export function formatPhoneDisplay(phone: string): string {
  return phone;
}

/** CNIC utilities — format: 35201-1234567-1 */
export function formatCnic(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 13);
  if (digits.length <= 5)  return digits;
  if (digits.length <= 12) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
}

export function isValidCnic(value: string): boolean {
  return /^\d{5}-\d{7}-\d$/.test(value);
}

/** Apply CNIC mask on every keystroke — call from onChange */
export function maskCnic(e: React.ChangeEvent<HTMLInputElement>): string {
  const prev    = e.currentTarget.dataset.prev ?? "";
  const current = e.target.value;
  // Allow backspace by not masking if shorter
  if (current.length < prev.length) return current;
  return formatCnic(current);
}
