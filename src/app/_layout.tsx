import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { AppearanceProvider } from '@/context/appearance-context';
import { AuthProvider, useAuth } from '@/context/auth-context';
import { localLearningDemo } from '@/features/ai-learning/config';
import { TabProvider, useTabNavigation } from '@/context/tab-context';
import { getPalette } from '@/constants/theme';
import { ToastProvider } from '@/components/states';
import { useAppFonts } from '@/design/fonts';
import { DesignProvider, designForRole, plainForRole } from '@/design/scope';
import { EngagementProvider } from '@/engagement/engagement-provider';
import { useTabBarHeight } from '@/hooks/use-tab-bar-height';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { tabsFor } from '@/navigation/role-tabs';
import { onNotificationTap } from '@/services/notifications';
import { openTestFromNotification } from '@/screens/student/tests-nav';
import { showStudents } from '@/screens/tuition/people-nav';
import { JoinTuitionScreen } from '@/screens/join-tuition-screen';
import { VerifyEmailScreen } from '@/screens/verify-email-screen';
import { ForcePasswordChangeScreen } from '@/screens/force-password-change';
import { LoginScreen, UnreachableScreen } from '@/screens/login-screen';

SplashScreen.preventAutoHideAsync();

/** Opens the tab a tapped notification is about (e.g. Tests for a new test). */
function NotificationTaps() {
  const { goToTab } = useTabNavigation();
  useEffect(
    () =>
      onNotificationTap(({ tab, showStudents: students, testId }) => {
        if (students) showStudents();
        if (testId) openTestFromNotification(testId);
        goToTab(tab);
      }),
    [goToTab],
  );
  return null;
}

/** The login screen, or the signed-in role's tabs. */
function SignedInGate() {
  const { status, user, retry, signOut } = useAuth();
  const palette = getPalette(useColorScheme() === 'dark');
  // Local synthetic demos only (never a release build): the AI Learning routes may be opened without a
  // login. The provider tree stays mounted either way, so routes still underneath, like the signed-in
  // tabs behind a pushed AI Learning screen, can always reach useAuth.
  const segments = useSegments();
  const demoRoute = localLearningDemo && segments[0] === 'ai-learning';

  if (status === 'loading') {
    return (
      <View style={[styles.loading, { backgroundColor: palette.background }]}>
        <ActivityIndicator color={palette.primary} />
      </View>
    );
  }
  if (demoRoute && (!user || status === 'unreachable')) return <Welcome><Stack screenOptions={{ headerShown: false }} /></Welcome>;
  // Before the role's tabs (login, sign-up, verify, join, the student's forced password change)
  // the app wears the student look, so it's consistent from the first screen.
  if (status === 'unreachable') return <Welcome><UnreachableScreen onRetry={retry} onLogOut={() => void signOut()} /></Welcome>;
  if (!user) return <Welcome><LoginScreen /></Welcome>;
  // Registered, but not yet in a tuition: first verify the email, then join.
  if (!user.role) return <Welcome>{user.emailVerified ? <JoinTuitionScreen /> : <VerifyEmailScreen />}</Welcome>;
  // Admin-created students must change their password before using the app.
  if (user.mustChangePassword && user.role === 'student') return <Welcome><ForcePasswordChangeScreen /></Welcome>;

  // Keyed by the user and workspace, so logging in as someone else, or switching an admin to the
  // Teacher workspace, starts on a fresh first tab with none of the other one's screens left over.
  const tabs = tabsFor(user.role);
  const stack = <Stack screenOptions={{ headerShown: false }} />;
  // The role's look (student → neobrutalism once it's switched on; teacher and tuition → classic)
  // covers its tabs, pushed screens, sheets and toasts.
  return (
    <DesignProvider design={designForRole(user.role)} plain={plainForRole(user.role)}>
      <TabProvider key={`${user.id}:${user.role}`} tabKeys={tabs.map((t) => t.key)}>
        <ToastLayer>
          <NotificationTaps />
          {/* Student progress (streak, goal, level) for every student screen, tabs and pushed ones alike. */}
          {user.role === 'student' ? <EngagementProvider>{stack}</EngagementProvider> : stack}
        </ToastLayer>
      </TabProvider>
    </DesignProvider>
  );
}

/** The screens before sign-in finishes, in the student look. */
function Welcome({ children }: { children: React.ReactNode }) {
  return <DesignProvider design={designForRole('student')}>{children}</DesignProvider>;
}

/** Toasts sit just above the floating tab bar. */
function ToastLayer({ children }: { children: React.ReactNode }) {
  return <ToastProvider bottomOffset={useTabBarHeight()}>{children}</ToastProvider>;
}

function NavigationShell() {
  const scheme = useColorScheme();
  return (
    <ThemeProvider value={scheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      <SignedInGate />
    </ThemeProvider>
  );
}

export default function TabLayout() {
  // The student look's font, bundled; the native splash stays up until it's ready.
  const fontsReady = useAppFonts();
  if (!fontsReady) return null;
  return (
    <AppearanceProvider>
      <AuthProvider>
        <NavigationShell />
      </AuthProvider>
    </AppearanceProvider>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
