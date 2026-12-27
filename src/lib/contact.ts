export interface ContactValues { name: string; email: string; message: string }
export type ContactErrors = Partial<Record<keyof ContactValues, string>>;

export function validateContact(v: ContactValues): ContactErrors {
  const e: ContactErrors = {};
  if (v.name.trim().length < 2) e.name = "Please enter your name (at least 2 characters).";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email.trim())) e.email = "Please enter a valid email address.";
  const m = v.message.trim().length;
  if (m < 10) e.message = "Please write at least 10 characters.";
  else if (m > 2000) e.message = "Please keep the message under 2000 characters.";
  return e;
}

/** There is no server: the form opens the visitor's own mail app with the message filled in. */
export function buildMailto(to: string, v: ContactValues): string {
  const subject = `Portfolio message from ${v.name.trim()}`;
  const body = `${v.message.trim()}\n\n— ${v.name.trim()} (${v.email.trim()})`;
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
