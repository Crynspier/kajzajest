export async function verifyTurnstileToken(
  token: string | null | undefined,
  remoteIp?: string | null
): Promise<{ ok: boolean; error?: string }> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  // Skip verification in development or when Turnstile is not configured
  if (!secret) {
    return { ok: true };
  }

  if (!token) {
    return { ok: false, error: "Nedostaje anti-bot provjera. Osvježi stranicu." };
  }

  try {
    const formData = new URLSearchParams();
    formData.append("secret", secret);
    formData.append("response", token);
    if (remoteIp) formData.append("remoteip", remoteIp);

    const res = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: formData.toString(),
      }
    );

    const data = (await res.json()) as { success?: boolean };
    if (!data.success) {
      return { ok: false, error: "Anti-bot provjera nije prošla. Pokušaj ponovno." };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Greška pri sigurnosnoj provjeri." };
  }
}
