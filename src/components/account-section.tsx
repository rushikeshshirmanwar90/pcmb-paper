import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';
import { useLook } from '@/design/look';
import { OwlFont } from '@/design/owl-tokens';
import { usePlainLook } from '@/design/scope';
import { confirmAction } from '@/components/confirm-action';
import { Badge, Card, Field, FormSheet, ListRow, PasswordField, SectionTitle, usePalette } from '@/components/kit';
import { useAuth, useSignedInUser } from '@/context/auth-context';

// Kept here as well, since screens already import it from this file.
export { confirmAction };

const ROLE_LABEL = { tuition: 'Tuition', teacher: 'Teacher', student: 'Student' } as const;

/**
 * The signed-in user's account, for every role's profile page: who they are,
 * editing their details, changing the password and logging out.
 */
export function AccountSection() {
  return (
    <>
      <ProfileHeader />
      <SectionTitle title="Account" />
      <AccountSettings />
    </>
  );
}

/**
 * The signed-in user's initials in a tile. Owl look: 64, radius 22, navy,
 * Fredoka (the Profile header, next to the heart owl). Decorative: the name is
 * always written beside or below it.
 */
export function Avatar({ size = 56 }: { size?: number }) {
  const palette = usePalette();
  const look = useLook();
  const user = useSignedInUser();
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[styles.avatar, { width: size, height: size, backgroundColor: palette.primary }, look.neo && { borderWidth: 2, borderColor: palette.ink }, look.owl && { borderRadius: Math.round(size * 0.34) }]}
    >
      <Text style={[styles.avatarText, { color: palette.onPrimary }, look.owl && styles.owlAvatarText]}>{initials(user.name)}</Text>
    </View>
  );
}

/** Who is signed in: initials, name, email and badges (role and tuition, unless `badges` replaces them). */
export function ProfileHeader({ badges }: { badges?: React.ReactNode }) {
  const palette = usePalette();
  const look = useLook();
  const plain = usePlainLook();
  const user = useSignedInUser();
  return (
    <Card>
      <View style={styles.identity} accessible accessibilityLabel={`${user.name}, ${user.email}`}>
        {/* Student owl look: the avatar sits in the sky header, beside the owl (teacher and tuition keep it here). */}
        {look.owl && !plain ? null : <Avatar />}
        <View style={styles.flex}>
          <Text style={[styles.name, { color: palette.foreground }]} numberOfLines={1}>
            {user.name}
          </Text>
          <Text style={[styles.email, { color: palette.mutedForeground }]} numberOfLines={1}>
            {user.email}
          </Text>
          <View style={styles.badges}>
            {badges ?? (
              <>
                {user.role ? <Badge label={ROLE_LABEL[user.role]} tone="primary" /> : null}
                {user.role && user.role !== 'tuition' && user.tuition.name ? <Badge label={user.tuition.name} /> : null}
              </>
            )}
          </View>
        </View>
      </View>
    </Card>
  );
}

/** Editing details, changing the password and logging out. */
export function AccountSettings() {
  const user = useSignedInUser();
  const { signOut } = useAuth();
  const [editing, setEditing] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [deleting, setDeleting] = useState(false);

  return (
    <>
      <Card style={styles.listCard}>
        <ListRow
          icon={{ ios: 'person.text.rectangle', android: 'badge' }}
          title="Edit your details"
          subtitle={[user.phone || 'No phone number', user.role === 'student' && user.parentPhone ? `Parent: ${user.parentPhone}` : null].filter(Boolean).join(' · ')}
          onPress={() => setEditing(true)}
        />
        <ListRow
          icon={{ ios: 'key', android: 'key' }}
          title="Change password"
          subtitle="Logs you out on your other devices"
          onPress={() => setChangingPassword(true)}
        />
        <ListRow
          icon={{ ios: 'rectangle.portrait.and.arrow.right', android: 'logout' }}
          title="Log out"
          onPress={() => confirmAction('Log out?', 'You will need your email and password to log in again.', 'Log out', () => void signOut())}
        />
        <ListRow
          icon={{ ios: 'trash', android: 'delete' }}
          title="Delete account"
          subtitle={user.role === 'tuition' ? 'Ask us to delete your institute and its data' : 'Permanently delete your account and data'}
          onPress={() => setDeleting(true)}
          last
        />
      </Card>

      <EditDetailsSheet visible={editing} onClose={() => setEditing(false)} />
      <ChangePasswordSheet visible={changingPassword} onClose={() => setChangingPassword(false)} />
      <DeleteAccountSheet visible={deleting} onClose={() => setDeleting(false)} />
    </>
  );
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}

function EditDetailsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const user = useSignedInUser();
  const { updateProfile, refresh } = useAuth();
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone);
  const [parentPhone, setParentPhone] = useState(user.parentPhone);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Start from the saved details each time the sheet opens.
  const [openedFor, setOpenedFor] = useState(false);
  if (visible !== openedFor) {
    setOpenedFor(visible);
    if (visible) {
      setName(user.name);
      setPhone(user.phone);
      setParentPhone(user.parentPhone);
      setError(null);
    }
  }

  // Details changed elsewhere (e.g. the name set by the platform admin): load them, and show them unless already edited.
  useEffect(() => {
    if (visible) void refresh().catch(() => {});
  }, [visible, refresh]);
  const [seenName, setSeenName] = useState(user.name);
  if (user.name !== seenName) {
    setSeenName(user.name);
    if (visible && name === seenName) setName(user.name);
  }

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await updateProfile({ name, phone, ...(user.role === 'student' ? { parentPhone } : {}) });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormSheet
      visible={visible}
      title="Your details"
      onClose={onClose}
      submitLabel="Save"
      onSubmit={save}
      submitting={saving}
      error={error}
      dirty={name !== user.name || phone !== user.phone || (user.role === 'student' && parentPhone !== user.parentPhone)}
    >
      <Field label="Name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" />
      <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
      {user.role === 'student' ? (
        <Field label="Parent's phone" value={parentPhone} onChangeText={setParentPhone} keyboardType="phone-pad" />
      ) : null}
      <Field label="Email" value={user.email} editable={false} hint="Your tuition can change the email you log in with." />
    </FormSheet>
  );
}

function ChangePasswordSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const palette = usePalette();
  const { changePassword } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Beside the password fields they're about. */
  const [nextError, setNextError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const [openedFor, setOpenedFor] = useState(false);
  if (visible !== openedFor) {
    setOpenedFor(visible);
    if (visible) {
      setCurrent('');
      setNext('');
      setConfirm('');
      setError(null);
      setNextError(null);
      setConfirmError(null);
      setDone(false);
    }
  }

  const save = async () => {
    const tooShort = next.length < 8;
    const mismatch = !tooShort && next !== confirm;
    setNextError(tooShort ? 'The new password needs at least 8 characters.' : null);
    setConfirmError(mismatch ? "The new passwords don't match." : null);
    if (tooShort || mismatch) return;
    setSaving(true);
    setError(null);
    try {
      await changePassword(current, next);
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't change the password. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormSheet
      visible={visible}
      title="Change password"
      onClose={onClose}
      submitLabel={done ? 'Done' : 'Change password'}
      onSubmit={done ? onClose : save}
      submitting={saving}
      error={error}
      dirty={!done && !!(current || next || confirm)}
    >
      {done ? (
        <Text style={[styles.done, { color: palette.foreground }]}>Your password is changed. You stay logged in here; other devices need the new password.</Text>
      ) : (
        <>
          <PasswordField label="Current password" value={current} onChangeText={setCurrent} autoComplete="current-password" textContentType="password" />
          <PasswordField
            label="New password"
            value={next}
            onChangeText={(t) => {
              setNext(t);
              setNextError(null);
            }}
            error={nextError}
            hint="At least 8 characters"
            autoComplete="new-password"
            textContentType="newPassword"
          />
          <PasswordField
            label="New password again"
            value={confirm}
            onChangeText={(t) => {
              setConfirm(t);
              setConfirmError(null);
            }}
            error={confirmError}
            autoComplete="new-password"
            textContentType="newPassword"
          />
        </>
      )}
    </FormSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 20, fontWeight: '800' },
  owlAvatarText: { fontFamily: OwlFont.heading.semibold, fontSize: 24, fontWeight: 'normal' },
  name: { fontSize: 18, fontWeight: '800' },
  email: { fontSize: 14, marginTop: 1 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  listCard: { paddingVertical: 0 },
  done: { fontSize: 15, lineHeight: 22 },
});

/**
 * Deleting the account (App Store guideline 5.1.1(v)): what goes, then the
 * password to confirm. A tuition's own account sends a request instead, since
 * its batches, tests and members' records go with it.
 */
export function DeleteAccountSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const palette = usePalette();
  const user = useSignedInUser();
  const { deleteAccount } = useAuth();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requested, setRequested] = useState(false);
  const owner = user.role === 'tuition';

  const [openedFor, setOpenedFor] = useState(false);
  if (visible !== openedFor) {
    setOpenedFor(visible);
    if (visible) {
      setPassword('');
      setError(null);
      setRequested(false);
    }
  }

  const go = () => {
    if (!password) return setError('Enter your password to confirm.');
    const run = async () => {
      setBusy(true);
      setError(null);
      try {
        const result = await deleteAccount(password);
        // A deleted account is logged out and this screen goes away with it.
        if (result === 'requested') setRequested(true);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't delete the account. Try again.");
      } finally {
        setBusy(false);
      }
    };
    confirmAction(
      owner ? 'Request deletion?' : 'Delete your account?',
      owner ? 'Your institute and everything in it will be permanently deleted.' : 'This cannot be undone.',
      owner ? 'Request deletion' : 'Delete account',
      () => void run()
    );
  };

  const lines = owner
    ? [
        'Your institute, its batches, timetable, tests and announcements',
        "Your login and your institute's logo and details",
        'Teachers and students keep their own accounts but leave your institute',
      ]
    : [
        'Your login and profile details',
        'Your test attempts and scores',
        'Your PYQ practice, self-assessments, XP and streaks',
        'Any request to join a tuition',
      ];

  return (
    <FormSheet
      visible={visible}
      title={owner ? 'Delete institute account' : 'Delete account'}
      onClose={onClose}
      submitLabel={requested ? 'Done' : owner ? 'Request deletion' : 'Delete my account'}
      onSubmit={requested ? onClose : go}
      submitting={busy}
      error={error}
    >
      {requested ? (
        <Text style={[styles.done, { color: palette.foreground }]}>
          We have your request. Your institute and its data will be permanently deleted within 7 days, and we will email {user.email} when it is done. You can keep using the app until then.
        </Text>
      ) : (
        <>
          <Text style={[styles.done, { color: palette.foreground }]}>{owner ? 'This permanently deletes:' : 'This permanently deletes, straight away:'}</Text>
          {lines.map((line) => (
            <Text key={line} style={[styles.email, { color: palette.mutedForeground }]}>
              {'•  '}
              {line}
            </Text>
          ))}
          <PasswordField label="Your password" value={password} onChangeText={(t) => { setPassword(t); setError(null); }} autoComplete="current-password" textContentType="password" />
        </>
      )}
    </FormSheet>
  );
}
