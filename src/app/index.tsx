import AppTabs from '@/components/app-tabs';
import { useAuth } from '@/context/auth-context';
import { WithMrOwl } from '@/features/mr-owl/mr-owl';
import { tabsFor } from '@/navigation/role-tabs';

/**
 * The signed-in app: the role's tabs; a student's have Mr. Owl, their study
 * buddy, in the corner. Screens pushed over them (e.g. a batch) sit above this route.
 */
export default function SignedInTabs() {
  const { user } = useAuth();
  if (!user?.role) return null;
  const tabs = <AppTabs tabs={tabsFor(user.role)} />;
  return user.role === 'student' ? <WithMrOwl>{tabs}</WithMrOwl> : tabs;
}
