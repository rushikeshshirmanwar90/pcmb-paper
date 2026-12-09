// The owl student look's tokens: exact handoff values, contrast, the app-palette mapping and the type scale.
//   node --experimental-strip-types --test tests/owl-tokens.test.mjs
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Owl, OwlFont, OwlMood, owlDark, owlLight, owlText, owlTypeScale, softShadow, toOwlAppPalette, OWL_BODY_FACES } from '../src/design/owl-tokens.ts';
import { contrast, FONT_OPTIONS, typeScale } from '../src/design/tokens.ts';

const AA = 4.5;
/** Non-text graphics (icons, the toggle knob) need 3:1. */
const GRAPHIC = 3;

describe('handoff values are exact (design/owl-handoff/tokens/owl-tokens.ts)', () => {
  test('owlLight', () => {
    assert.deepEqual(owlLight, {
      bg: '#FFF8EE', surface: '#FFFFFF', surface2: '#FBEFDC',
      ink: '#1B2340', muted: '#655D4E', border: '#EEDDC2',
      primary: '#16213E', onPrimary: '#FFFFFF',
      gold: '#F5B82E', onGold: '#2A1C05', goldSoft: '#FFF0C9', goldInk: '#7A4A2A',
      orange: '#E8711E', orangeSoft: '#FDE3CE', orangeInk: '#A3440A',
      green: '#2E8B57', greenSoft: '#DDF1E5', greenInk: '#22693F',
      slateSoft: '#E6E9F5', slateInk: '#3F4C7E',
      tile: '#F7E6CC', tileInk: '#16213E',
      tab: '#FFFFFF', sky: '#FFF0D6', track: '#F1E3CC',
      star: '#F5B82E', dot: '#E8711E',
    });
  });
  test('owlDark has the same keys as owlLight', () => {
    assert.deepEqual(Object.keys(owlDark).sort(), Object.keys(owlLight).sort());
  });
  test('shape', () => {
    assert.deepEqual(Owl.radius, { chip: 999, button: 999, input: 16, tile: 12, card: 22, sheet: 28, header: 32, hero: 40 });
    assert.deepEqual(Owl.border, { card: 1.5, input: 1.5 });
    assert.deepEqual(Owl.shadow.light, { color: '#7A4A2A', opacity: 0.1, radius: 18, offsetY: 6, elevation: 3 });
    assert.deepEqual(Owl.size, { button: 48, buttonCompact: 40, input: 52, iconTile: 40, tabPill: { w: 52, h: 34 }, touchMin: 44 });
  });
  test('test module owls are the handoff ones', () => {
    assert.equal(OwlMood.testQuestion, 'reading');
    assert.equal(OwlMood.testPaused, 'sad');
  });
});

describe('contrast (WCAG AA), light', () => {
  const o = owlLight;
  test('ink on every page, card, tile and soft fill', () => {
    for (const bg of ['bg', 'surface', 'surface2', 'sky', 'tile', 'tab', 'goldSoft', 'orangeSoft', 'greenSoft', 'slateSoft']) {
      assert.ok(contrast(o.ink, o[bg]) >= AA, `ink on ${bg}: ${contrast(o.ink, o[bg]).toFixed(2)}`);
    }
  });
  test('muted (secondary text) on bg, surface, surface2, the sky header and tiles', () => {
    for (const bg of ['bg', 'surface', 'surface2', 'sky', 'tile']) {
      assert.ok(contrast(o.muted, o[bg]) >= AA, `muted on ${bg}: ${contrast(o.muted, o[bg]).toFixed(2)}`);
    }
  });
  test('each chip ink on its soft fill', () => {
    for (const [fg, bg] of [['goldInk', 'goldSoft'], ['orangeInk', 'orangeSoft'], ['greenInk', 'greenSoft'], ['slateInk', 'slateSoft']]) {
      assert.ok(contrast(o[fg], o[bg]) >= AA, `${fg} on ${bg}: ${contrast(o[fg], o[bg]).toFixed(2)}`);
    }
  });
  test('button text on its fill', () => {
    for (const [fg, bg] of [['onPrimary', 'primary'], ['onGold', 'gold'], ['tileInk', 'tile']]) {
      assert.ok(contrast(o[fg], o[bg]) >= AA, `${fg} on ${bg}: ${contrast(o[fg], o[bg]).toFixed(2)}`);
    }
  });
  test('links (slateInk) and Log out (orangeInk) on surface and bg', () => {
    for (const fg of ['slateInk', 'orangeInk']) for (const bg of ['surface', 'bg']) {
      assert.ok(contrast(o[fg], o[bg]) >= AA, `${fg} on ${bg}: ${contrast(o[fg], o[bg]).toFixed(2)}`);
    }
  });
  test('coloured icons in tiles reach 3:1', () => {
    for (const fg of ['tileInk', 'goldInk', 'slateInk', 'greenInk', 'orangeInk']) {
      assert.ok(contrast(o[fg], o.tile) >= GRAPHIC, `${fg} on tile: ${contrast(o[fg], o.tile).toFixed(2)}`);
    }
  });
  test('fills that are NOT text colours (app-text maps them to their ink)', () => {
    // If one of these ever passes AA the mapping in components/app-text.tsx can be relaxed.
    assert.ok(contrast(o.gold, o.surface) < AA);
    assert.ok(contrast(o.orange, o.surface) < AA);
    assert.ok(contrast(o.green, o.surface) < AA);
  });
});

describe('app palette mapping (toOwlAppPalette)', () => {
  const classic = {
    primary: '#000001', primaryHover: '#000002', primarySoft: '#000003', primaryBorder: '#000004', primaryInk: '#000005', onPrimary: '#000006', tabSelected: '#000007',
    brand: '#000008', secondary: '#000009', background: '#00000A', card: '#00000B', cardForeground: '#00000C', popover: '#00000D', navy: '#181715', navy2: '#252320',
    sidebar: '#00000E', sidebarForeground: '#00000F', sidebarHover: '#000010', sidebarActive: '#000011', sidebarBorder: '#000012', foreground: '#000013',
    mutedForeground: '#000014', muted: '#000015', border: '#000016', borderStrong: '#000017', input: '#000018', success: '#000019', successSoft: '#00001A',
    successBorder: '#00001B', successInk: '#00001C', warning: '#00001D', warningSoft: '#00001E', warningBorder: '#00001F', warningInk: '#000020', danger: '#000021',
    dangerSoft: '#000022', dangerBorder: '#000023', dangerInk: '#000024', violet: '#000025', violetSoft: '#000026', violetBorder: '#000027', white: '#000028',
    ink: '#000029', inkSoft: '#00002A', mutedText: '#00002B', line: '#00002C', canvas: '#00002D', surface: '#00002E', subtle: '#00002F',
  };
  const p = toOwlAppPalette(classic, owlLight);

  test('every classic colour is re-pointed at an owl colour (only the unused navy pair is kept)', () => {
    const owlValues = new Set(Object.values(owlLight));
    for (const [k, v] of Object.entries(classic)) {
      if (k === 'navy' || k === 'navy2') continue;
      assert.ok(owlValues.has(p[k]), `${k} still classic (${p[k]})`);
      assert.notEqual(p[k], v);
    }
  });
  test('the exact owl tokens ride along under owl', () => {
    assert.deepEqual(p.owl, owlLight);
  });
  test('by meaning: navy main button, beige borders, calm orange for problems', () => {
    assert.equal(p.primary, owlLight.primary);
    assert.equal(p.onPrimary, owlLight.onPrimary);
    assert.equal(p.border, owlLight.border);
    assert.equal(p.background, owlLight.bg);
    assert.equal(p.mutedForeground, owlLight.muted);
    assert.equal(p.danger, owlLight.orange);
    assert.equal(p.dangerInk, owlLight.orangeInk);
  });
  test('classic text-on-fill pairs stay readable', () => {
    const pairs = [
      ['foreground', 'background'], ['foreground', 'card'], ['foreground', 'secondary'], ['mutedForeground', 'background'], ['mutedForeground', 'card'],
      ['mutedForeground', 'secondary'], ['onPrimary', 'primary'], ['white', 'primary'], ['primaryInk', 'primarySoft'], ['successInk', 'successSoft'],
      ['warningInk', 'warningSoft'], ['dangerInk', 'dangerSoft'], ['dangerInk', 'card'], ['primary', 'card'], ['violet', 'violetSoft'], ['onAccent', 'highlight'],
    ];
    for (const [fg, bg] of pairs) assert.ok(contrast(p[fg], p[bg]) >= AA, `${fg} on ${bg}: ${contrast(p[fg], p[bg]).toFixed(2)}`);
  });
});

describe('type', () => {
  test('owlText resolves every OwlType entry to a Fredoka or Nunito face', () => {
    const faces = new Set([...Object.values(OwlFont.heading), ...Object.values(OwlFont.body)]);
    for (const [k, s] of Object.entries(owlText)) assert.ok(faces.has(s.fontFamily), `${k}: ${s.fontFamily}`);
    assert.equal(owlText.screenTitle.fontFamily, 'Fredoka_600SemiBold');
    assert.equal(owlText.screenTitle.fontSize, 30);
    assert.equal(owlText.body.fontFamily, 'Nunito_600SemiBold');
    assert.equal(owlText.overline.textTransform, 'uppercase');
  });
  test('owlTypeScale has every variant of the neo scale, so NeoText-style callers keep working', () => {
    assert.deepEqual(Object.keys(owlTypeScale()).sort(), Object.keys(typeScale(FONT_OPTIONS.chivo)).sort());
  });
  test('headings and numbers are Fredoka, everything else Nunito', () => {
    const t = owlTypeScale();
    for (const k of ['display', 'title', 'heading', 'number', 'bigNumber']) assert.match(t[k].fontFamily, /^Fredoka_/, k);
    for (const k of ['subheading', 'body', 'bodySm', 'label', 'caption', 'overline']) assert.match(t[k].fontFamily, /^Nunito_/, k);
  });
  test('body faces by weight are the four loaded Nunito weights', () => {
    assert.deepEqual(new Set(Object.values(OWL_BODY_FACES)), new Set(Object.values(OwlFont.body)));
  });
});

test('soft shadow is the warm, blurred one', () => {
  assert.deepEqual(softShadow(), { boxShadow: '0px 6px 18px 0px rgba(122,74,42,0.1)' });
});
