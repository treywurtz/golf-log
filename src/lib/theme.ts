import { useColorScheme } from 'react-native';

// Tan scorebook paper, brown ink, fairway green, flag red. Same palette as the web version.
const light = {
  bg: '#EFE4CC',
  page: '#F8F1E0',
  ink: '#3B2A19',
  soft: '#7A6248',
  rule: '#D9C7A4',
  green: '#2F5D3A',
  onGreen: '#FFFFFF',
  red: '#9B2F22',
  field: '#FFFDF6',
  chip: '#E4D6B8',
  here: '#E3ECD9',
};
const dark: typeof light = {
  bg: '#211A12',
  page: '#2C2318',
  ink: '#F0E4CC',
  soft: '#BFA985',
  rule: '#4A3B2A',
  green: '#8CC49A',
  onGreen: '#16210F',
  red: '#E88B7C',
  field: '#241C13',
  chip: '#3D3021',
  here: '#24361F',
};
export type Colors = typeof light;

export const fonts = {
  title: 'Lora_700Bold',
  titleMed: 'Lora_500Medium',
  note: 'Lora_400Regular_Italic',
  body: 'SourceSans3_400Regular',
  bodyBold: 'SourceSans3_600SemiBold',
};

export function useColors(): Colors {
  return useColorScheme() === 'dark' ? dark : light;
}
