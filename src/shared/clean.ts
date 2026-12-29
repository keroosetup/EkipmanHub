/** Kullanıcı adı, dosya ve cihaz yolu, uzun seri numarası ve e-posta hiçbir rapora girmez. */
export const clean = (text: string): string =>
  text
    .replace(/\\\\[?.]\\\S+/g, "[cihaz yolu]")
    .replace(/(file:\/\/\/?)?[a-z]:[\\/][^\n"')]*/gi, "[dosya]")
    .replace(/\{?[0-9a-f]{8}-[0-9a-f-]{27}\}?/gi, "[kimlik]")
    .replace(/\b(?=\w*\d)[A-Z0-9]{12,}\b/g, "[seri]")
    .replace(/[\w.+-]+@[\w-]+\.\w+/g, "[e-posta]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);
