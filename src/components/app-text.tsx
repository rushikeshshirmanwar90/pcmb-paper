import React from 'react';
import { Platform, StyleSheet, Text as RNText, TextInput as RNTextInput, type TextInputProps, type TextProps, type TextStyle } from 'react-native';
import { OWL_BODY_FACES } from '@/design/owl-tokens';
import { neoAppPalette, owlAppPalette } from '@/design/palette';
import { useDesign, useFontOption, useIsDark } from '@/design/scope';
import { faceForWeight, FONT_OPTIONS } from '@/design/tokens';

// Drop-in Text and TextInput for screens that render in every look. Classic:
// exactly React Native's components, untouched. Student looks: the weight
// becomes the right face of the look's font (Android ignores fontWeight on
// custom fonts), and a fill colour used as text turns readable.
//   neo: yellow, pink or mint text fails contrast; accents are fills, never text → ink.
//   owl: Nunito by weight; gold, orange and green fills used as text → their *Ink.

const ACCENTS = ['primary', 'success', 'warning', 'danger', 'violet', 'info', 'highlight', 'doodle', 'primaryHover', 'brand', 'tabSelected'] as const;

function useMappedTextStyle(style: TextProps['style'], owl: boolean): TextStyle[] {
  const option = useFontOption();
  const dark = useIsDark();
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  const out: { fontFamily?: string; fontWeight?: TextStyle['fontWeight']; color?: string } = {};
  const family = flat.fontFamily;
  const keepFamily = family && (family.includes('_') || /mono/i.test(family));
  if (!keepFamily) {
    out.fontFamily = faceForWeight(owl ? OWL_BODY_FACES : FONT_OPTIONS[option], flat.fontWeight as string | undefined, flat.fontSize ?? 14);
    out.fontWeight = 'normal';
  }
  if (typeof flat.color === 'string') {
    if (owl) {
      const o = owlAppPalette(dark).owl;
      const ink: Record<string, string> = { [o.gold]: o.goldInk, [o.star]: o.goldInk, [o.orange]: o.orangeInk, [o.green]: o.greenInk };
      if (ink[flat.color]) out.color = ink[flat.color];
    } else {
      const p = neoAppPalette(dark);
      if (ACCENTS.some((k) => p[k] === flat.color)) out.color = p.ink;
    }
  }
  return Platform.OS === 'android' ? [out as TextStyle, { includeFontPadding: false }] : [out as TextStyle];
}

function MappedText({ style, owl, ...rest }: TextProps & { owl: boolean }) {
  const extra = useMappedTextStyle(style, owl);
  return <RNText maxFontSizeMultiplier={1.6} {...rest} style={[style, ...extra]} />;
}

export function Text(props: TextProps & { ref?: React.Ref<React.ComponentRef<typeof RNText>> }) {
  const design = useDesign();
  return design === 'classic' ? <RNText {...props} /> : <MappedText {...props} owl={design === 'owl'} />;
}

function MappedInput({ style, owl, ...rest }: TextInputProps & { owl: boolean }) {
  const extra = useMappedTextStyle(style, owl);
  return <RNTextInput maxFontSizeMultiplier={1.4} {...rest} style={[style, ...extra]} />;
}

export function TextInput(props: TextInputProps & { ref?: React.Ref<React.ComponentRef<typeof RNTextInput>> }) {
  const design = useDesign();
  return design === 'classic' ? <RNTextInput {...props} /> : <MappedInput {...props} owl={design === 'owl'} />;
}
