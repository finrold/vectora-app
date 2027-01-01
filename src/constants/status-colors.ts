// Cores de status da aba Corpo e razão de contraste WCAG 2.x. Sem imports de React Native, para rodar no Vitest.

export type StatusTheme = 'light' | 'dark';

export const STATUS_COLORS: Record<StatusTheme, { error: string; success: string }> = {
  light: { error: '#B3261E', success: '#1B5E20' },
  dark: { error: '#FF8A80', success: '#81C784' },
};

function channelToLinear(channel: number): number {
  const srgb = channel / 255;
  return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
  const value = hex.replace('#', '');
  const r = channelToLinear(Number.parseInt(value.slice(0, 2), 16));
  const g = channelToLinear(Number.parseInt(value.slice(2, 4), 16));
  const b = channelToLinear(Number.parseInt(value.slice(4, 6), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Razão de contraste entre duas cores hexadecimais de seis dígitos (ex.: "#C62828").
 * Vai de 1 (cores iguais) a 21 (preto sobre branco).
 */
export function contrastRatio(foreground: string, background: string): number {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}
