export type AppColorScheme = 'light' | 'dark';

export type AppColors = {
  background: string;
  surface: string;
  surfaceMuted: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  border: string;
  accent: string;
  accentText: string;
  accentSoft: string;
  danger: string;
  dangerSoft: string;
  success: string;
  warning: string;
  tabBar: string;
  inputBackground: string;
  overlay: string;
};

export const lightColors: AppColors = {
  background: '#F5F5F7',
  surface: '#FFFFFF',
  surfaceMuted: '#EEF0F3',
  text: '#1B1C1F',
  textSecondary: '#646A73',
  textTertiary: '#9A9FA8',
  border: '#E2E4E9',
  accent: '#F07C3C',
  accentText: '#FFFFFF',
  accentSoft: '#FFF1E7',
  danger: '#E5484D',
  dangerSoft: '#FDECEC',
  success: '#2F9E44',
  warning: '#C27A00',
  tabBar: '#FFFFFF',
  inputBackground: '#FFFFFF',
  overlay: 'rgba(0, 0, 0, 0.35)',
};

export const darkColors: AppColors = {
  background: '#0F1012',
  surface: '#1A1B1E',
  surfaceMuted: '#24262A',
  text: '#F5F5F7',
  textSecondary: '#A1A5AD',
  textTertiary: '#70757E',
  border: '#2E3136',
  accent: '#FF9A5C',
  accentText: '#1A1B1E',
  accentSoft: '#3A2418',
  danger: '#FF6B6B',
  dangerSoft: '#3A1F21',
  success: '#51CF66',
  warning: '#F0B429',
  tabBar: '#15161A',
  inputBackground: '#1A1B1E',
  overlay: 'rgba(0, 0, 0, 0.55)',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 18,
  pill: 999,
} as const;

export const maxContentWidth = 960;
