import React from 'react';
import { type StyleProp, type ViewStyle, View } from 'react-native';
import { Image } from 'expo-image';
import { useReducedMotion } from 'react-native-reanimated';
import { usePlainLook } from '@/design/scope';

// The owl look's artwork (design/owl-handoff/assets/owl, copied to assets/owl).
// Stills are transparent PNGs; the animated files are looping WebPs (~1.4 s)
// drawn on a larger canvas, so the motion has room. Both are decorative: the
// screen's words say the same, so screen readers skip them.
//
// Test module (instructions, question, palette, submit, paused): still only,
// pass `still`. Light theme only for now (still-dark-bg comes with owlDark).

type Size = { w: number; h: number };
type OwlArt = { still: number; stillSize: Size; animated?: number; animatedSize?: Size };

export const owlArt = {
  hello: { still: require('../../assets/owl/still/owl-hello.png'), stillSize: { w: 167, h: 200 }, animated: require('../../assets/owl/animated/owl-hello.webp'), animatedSize: { w: 223, h: 256 } },
  wink: { still: require('../../assets/owl/still/owl-wink.png'), stillSize: { w: 175, h: 200 }, animated: require('../../assets/owl/animated/owl-wink.webp'), animatedSize: { w: 231, h: 256 } },
  heart: { still: require('../../assets/owl/still/owl-heart.png'), stillSize: { w: 190, h: 200 }, animated: require('../../assets/owl/animated/owl-heart.webp'), animatedSize: { w: 246, h: 256 } },
  grad: { still: require('../../assets/owl/still/owl-grad.png'), stillSize: { w: 185, h: 206 }, animated: require('../../assets/owl/animated/owl-grad.webp'), animatedSize: { w: 241, h: 262 } },
  reading: { still: require('../../assets/owl/still/owl-reading.png'), stillSize: { w: 164, h: 184 }, animated: require('../../assets/owl/animated/owl-reading.webp'), animatedSize: { w: 214, h: 234 } },
  cheer: { still: require('../../assets/owl/still/owl-cheer.png'), stillSize: { w: 204, h: 192 }, animated: require('../../assets/owl/animated/owl-cheer.webp'), animatedSize: { w: 260, h: 254 } },
  sleep: { still: require('../../assets/owl/still/owl-sleep.png'), stillSize: { w: 177, h: 192 }, animated: require('../../assets/owl/animated/owl-sleep.webp'), animatedSize: { w: 229, h: 244 } },
  sad: { still: require('../../assets/owl/still/owl-sad.png'), stillSize: { w: 150, h: 172 }, animated: require('../../assets/owl/animated/owl-sad.webp'), animatedSize: { w: 198, h: 220 } },
  confused: { still: require('../../assets/owl/still/owl-confused.png'), stillSize: { w: 118, h: 212 }, animated: require('../../assets/owl/animated/owl-confused.webp'), animatedSize: { w: 176, h: 270 } },
  moon: { still: require('../../assets/owl/still/moon.png'), stillSize: { w: 234, h: 222 }, animated: require('../../assets/owl/animated/moon.webp'), animatedSize: { w: 298, h: 286 } },
  lantern: { still: require('../../assets/owl/still/lantern.png'), stillSize: { w: 64, h: 106 }, animated: require('../../assets/owl/animated/lantern.webp'), animatedSize: { w: 100, h: 142 } },
  books: { still: require('../../assets/owl/still/books.png'), stillSize: { w: 130, h: 70 } },
  hero: { still: require('../../assets/owl/still/hero.png'), stillSize: { w: 400, h: 415 } },
} satisfies Record<string, OwlArt>;

export type OwlArtName = keyof typeof owlArt;

/**
 * An owl (or the moon, lantern, books, hero) at `width` points wide. The box
 * is the still's shape at that width whichever file plays: the animated
 * canvas is larger, so it's drawn bigger and its extra margin trimmed with
 * negative margins (as the reference does), and the owl stays the same size
 * and place when it switches between still and animated.
 *
 * Animated WebP normally; the still PNG when `still` is set (test module) or
 * Reduce Motion is on, or when the art has no animated file.
 */
export function OwlImage({ name, width, still = false, style }: { name: OwlArtName; width: number; still?: boolean; style?: StyleProp<ViewStyle> }) {
  const reduce = useReducedMotion();
  const plain = usePlainLook();
  const art: OwlArt = owlArt[name];
  // Teacher and tuition (plain mode): no owl pictures.
  if (plain) return null;
  const s = width / art.stillSize.w;
  const box = { width, height: Math.round(art.stillSize.h * s * 10) / 10 };
  const animated = !still && !reduce && art.animated !== undefined && art.animatedSize !== undefined;
  const hidden = { accessible: false, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const };
  if (!animated) {
    return (
      <View pointerEvents="none" {...hidden} style={[box, style]}>
        <Image source={art.still} style={box} contentFit="contain" cachePolicy="memory-disk" transition={0} accessible={false} />
      </View>
    );
  }
  const a = art.animatedSize!;
  const w = a.w * s;
  const h = a.h * s;
  return (
    <View pointerEvents="none" {...hidden} style={[box, style]}>
      <Image
        source={art.animated}
        autoplay
        style={{ width: w, height: h, marginHorizontal: -(w - box.width) / 2, marginVertical: -(h - box.height) / 2 }}
        contentFit="contain"
        cachePolicy="memory-disk"
        transition={0}
        accessible={false}
      />
    </View>
  );
}
