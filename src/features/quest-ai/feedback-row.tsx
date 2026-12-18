import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';
import { Icon, usePalette } from '@/components/kit';
import { confirmAction } from '@/components/confirm-action';
import { hideContent, sendFeedback, type FeedbackKind, type FeedbackReason } from '@/features/ai-learning/api';
import { voteAfterSave, type Vote } from './links';

const REASONS: { value: FeedbackReason; label: string }[] = [
  { value: 'wrong', label: 'Something is wrong' },
  { value: 'confusing', label: 'Confusing' },
  { value: 'too-basic', label: 'Too basic' },
  { value: 'too-long', label: 'Too long' },
];

/**
 * "Did this help?" under any AI text (Quest AI quality loop). A "no" counts at once, then asks why in one tap. A
 * teacher also gets Hide: the text is removed for every student and a new one is written.
 */
export function FeedbackRow({ contentId, kind, canHide = false, hideExtra, onHidden }: { contentId: string; kind: FeedbackKind; canHide?: boolean; hideExtra?: { testId?: string; index?: number }; onHidden?: () => void }) {
  const palette = usePalette();
  const [vote, setVote] = useState<Vote>(null);
  const [error, setError] = useState<string | null>(null);
  // One save at a time, in the order tapped: a reason must not be overwritten by a slower "No" before it.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const send = (helpful: boolean, reason: FeedbackReason | null = null) => {
    setError(null);
    queue.current = queue.current.catch(() => undefined).then(() => sendFeedback(contentId, kind, helpful, reason));
    (queue.current as Promise<unknown>).then(() => setVote((now) => voteAfterSave(now, { helpful, reason }))).catch((e: Error) => setError(e.message));
  };
  const hide = () =>
    confirmAction('Hide this explanation?', 'Students stop seeing it at once. A new one is written for everyone, in every tuition.', 'Hide', () => {
      hideContent(contentId, kind, hideExtra).then(() => onHidden?.()).catch((e: Error) => setError(e.message));
    });
  return (
    <View style={styles.wrap}>
      {vote === 'sent' ? (
        <Text style={[styles.small, { color: palette.mutedForeground }]}>Thanks, that helps us improve these.</Text>
      ) : vote === 'no' ? (
        <View style={styles.row}>
          <Text style={[styles.small, { color: palette.mutedForeground }]}>What was wrong?</Text>
          {REASONS.map((r) => (
            <Chip key={r.value} label={r.label} onPress={() => send(false, r.value)} />
          ))}
        </View>
      ) : (
        <View style={styles.row}>
          <Text style={[styles.small, { color: palette.mutedForeground }]}>Did this help?</Text>
          <Chip label="Yes" icon={{ ios: 'hand.thumbsup', android: 'thumb_up' }} onPress={() => { setVote('yes'); send(true); }} />
          <Chip label="No" icon={{ ios: 'hand.thumbsdown', android: 'thumb_down' }} onPress={() => { setVote('no'); send(false); }} />
          {canHide ? <Chip label="Hide" icon={{ ios: 'eye.slash', android: 'visibility_off' }} onPress={hide} /> : null}
        </View>
      )}
      {error ? <Text style={[styles.small, { color: palette.dangerInk }]}>{error}</Text> : null}
    </View>
  );
}

function Chip({ label, icon, onPress }: { label: string; icon?: React.ComponentProps<typeof Icon>['name']; onPress: () => void }) {
  const palette = usePalette();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={({ pressed }) => [styles.chip, { borderColor: palette.border, opacity: pressed ? 0.6 : 1 }]}>
      {icon ? <Icon name={icon} size={14} color={palette.foreground} /> : null}
      <Text style={[styles.small, { color: palette.foreground }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6, marginTop: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, minHeight: 32 },
  small: { fontSize: 13, lineHeight: 18 },
});
