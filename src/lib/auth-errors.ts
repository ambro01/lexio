/** Polish messages for the auth failures a user can meet; Supabase itself only returns English text. */
export const AUTH_NOT_CONFIGURED = "Supabase nie jest skonfigurowany";

const FALLBACK = "Coś poszło nie tak. Spróbuj ponownie.";

const MESSAGES = new Map<string, string>([
  ["invalid_credentials", "Nieprawidłowy email lub hasło."],
  ["email_not_confirmed", "Potwierdź adres email, zanim się zalogujesz."],
  ["user_already_exists", "Konto z tym adresem email już istnieje."],
  ["email_exists", "Konto z tym adresem email już istnieje."],
  ["email_address_invalid", "Podaj prawidłowy adres email."],
  ["validation_failed", "Sprawdź, czy dane są wpisane poprawnie."],
  ["weak_password", "Hasło jest za słabe. Wybierz dłuższe lub trudniejsze."],
  ["same_password", "Nowe hasło musi różnić się od obecnego."],
  ["signup_disabled", "Rejestracja jest obecnie wyłączona."],
  ["over_email_send_rate_limit", "Wysłano zbyt wiele wiadomości. Spróbuj ponownie później."],
  ["over_request_rate_limit", "Zbyt wiele prób. Spróbuj ponownie za chwilę."],
]);

export function authErrorMessage(error: { code?: string | undefined; status?: number | undefined }): string {
  const message = error.code === undefined ? undefined : MESSAGES.get(error.code);
  if (message !== undefined) return message;
  // The user sees only the general text, so keep the cause in the Workers logs; no user content.
  // eslint-disable-next-line no-console -- intentional observability log
  console.log(JSON.stringify({ event: "auth_error_unmapped", code: error.code, status: error.status }));
  return FALLBACK;
}
