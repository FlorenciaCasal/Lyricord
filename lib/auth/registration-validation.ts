export const MAX_EMAIL_LENGTH = 254;
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type RegistrationInput = { email?: unknown; password?: unknown; confirmPassword?: unknown; acceptTerms?: unknown };
export type RegistrationValidation =
  | { valid: true; email: string; password: string }
  | { valid: false; message: string };

export function validateRegistrationInput(input: RegistrationInput): RegistrationValidation {
  const email = String(input.email ?? "").trim().toLowerCase();
  const password = String(input.password ?? "");
  const confirmPassword = String(input.confirmPassword ?? "");
  if (!email || !password || !confirmPassword) return { valid: false, message: "Completá todos los campos." };
  if (!EMAIL_PATTERN.test(email) || email.length > MAX_EMAIL_LENGTH) return { valid: false, message: "Ingresá un email válido." };
  if (input.acceptTerms !== true) return { valid: false, message: "Tenés que aceptar los términos para crear una cuenta." };
  if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    return { valid: false, message: `La contraseña debe tener entre ${MIN_PASSWORD_LENGTH} y ${MAX_PASSWORD_LENGTH} caracteres.` };
  }
  if (password !== confirmPassword) return { valid: false, message: "Las contraseñas no coinciden." };
  return { valid: true, email, password };
}
