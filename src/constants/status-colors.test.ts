import { describe, expect, it } from 'vitest';
import { contrastRatio, STATUS_COLORS } from './status-colors';

// Fundos de seção de Colors.light.backgroundElement e Colors.dark.backgroundElement.
// Não importados de theme.ts, porque esse módulo importa react-native e o CSS global.
const SECTION_BACKGROUND = {
  light: '#F0F0F3',
  dark: '#212225',
} as const;

const MIN_CONTRAST = 4.5;

describe('preservação de contrastRatio', () => {
  // Feature: body-black-screen-fix, Property 2: Preservation - contrastRatio mantém a fórmula WCAG
  it('devolve 21 para preto sobre branco e 1 para cores iguais', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#C62828', '#C62828')).toBe(1);
  });
});

// Texto principal e secundário de Colors[theme] (constants/theme.ts).
const TEXT_COLORS = {
  light: { text: '#000000', textSecondary: '#60646C' },
  dark: { text: '#ffffff', textSecondary: '#B0B4BA' },
} as const;

describe('contraste das cores de status da aba Corpo', () => {
  // Feature: body-black-screen-fix, Property 1: Fix Checking - cores de status legíveis
  it('erro e sucesso têm contraste mínimo de 4,5 contra o fundo da seção em cada tema', () => {
    for (const theme of ['light', 'dark'] as const) {
      const background = SECTION_BACKGROUND[theme];
      expect(contrastRatio(STATUS_COLORS[theme].error, background)).toBeGreaterThanOrEqual(MIN_CONTRAST);
      expect(contrastRatio(STATUS_COLORS[theme].success, background)).toBeGreaterThanOrEqual(MIN_CONTRAST);
    }
  });

  // Feature: body-black-screen-fix, Property 1: Fix Checking - texto legível na seção
  it('texto principal e secundário têm contraste mínimo de 4,5 contra o fundo da seção em cada tema', () => {
    for (const theme of ['light', 'dark'] as const) {
      const background = SECTION_BACKGROUND[theme];
      expect(contrastRatio(TEXT_COLORS[theme].text, background)).toBeGreaterThanOrEqual(MIN_CONTRAST);
      expect(contrastRatio(TEXT_COLORS[theme].textSecondary, background)).toBeGreaterThanOrEqual(MIN_CONTRAST);
    }
  });
});
