// LGPD identity masking utilities for Empregômetro (Lei 13.709/2018)

// LGPD anonymizer for public display of contributor display names
export function maskRealName(name: string): string {
  if (!name || typeof name !== "string") return "Colaborador Anônimo";
  const trimmed = name.trim();
  if (!trimmed) return "Colaborador Anônimo";
  const parts = trimmed.split(/\s+/);
  if (parts.length === 1) {
    const first = parts[0];
    return first.length > 2
      ? `${first.charAt(0)}***${first.charAt(first.length - 1)}`
      : `${first.charAt(0)}***`;
  }
  return parts
    .map((p) => {
      if (p.length <= 2) return `${p.charAt(0)}*`;
      return `${p.charAt(0)}***`;
    })
    .join(" ");
}
