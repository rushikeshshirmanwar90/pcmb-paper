import React from 'react';
import type { Role } from '@/constants/school';
import type { AppTab } from '@/navigation/tabs';
import { TuitionHomeScreen } from '@/screens/tuition/tuition-home';
import { TuitionBatchesScreen } from '@/screens/tuition/tuition-batches';
import { TuitionPeopleScreen } from '@/screens/tuition/tuition-people';
import { TuitionProfileScreen } from '@/screens/tuition/tuition-profile';
import { TeacherHomeScreen } from '@/screens/teacher/teacher-home';
import { TeacherBatchesScreen } from '@/screens/teacher/teacher-batches';
import { TEACHER_SYLLABUS_TAB, TeacherSyllabusScreen } from '@/screens/teacher/teacher-syllabus';
import { TeacherTestsScreen } from '@/screens/teacher/teacher-tests';
import { TeacherProfileScreen } from '@/screens/teacher/teacher-profile';
import { StudentHomeScreen } from '@/screens/student/student-home';
import { StudentTestsScreen } from '@/screens/student/student-tests';
import { StudentRoadmapScreen } from '@/screens/student/student-roadmap';
import { PRACTICE_TAB, StudentPracticeScreen } from '@/screens/student/student-practice';
import { StudentProfileScreen } from '@/screens/student/student-profile';

// The bottom tabs each role sees after logging in.

const PROFILE_TAB: Omit<AppTab, 'render'> = {
  key: 'profile',
  label: 'Profile',
  icon: { sf: { default: 'person.crop.circle', selected: 'person.crop.circle.fill' }, md: 'account_circle' },
};

const HOME_ICON: AppTab['icon'] = { sf: { default: 'house', selected: 'house.fill' }, md: 'home' };

/**
 * Teacher login: their day, batches, the syllabus (mark the topics each batch
 * has covered), the Test Room (now includes saved PDFs), and their profile.
 */
const TEACHER_TABS: AppTab[] = [
  { key: 'home', label: 'Home', icon: HOME_ICON, render: () => <TeacherHomeScreen /> },
  {
    key: 'batches',
    label: 'Batches',
    icon: { sf: { default: 'square.grid.2x2', selected: 'square.grid.2x2.fill' }, md: 'grid_view' },
    render: () => <TeacherBatchesScreen />,
  },
  {
    key: TEACHER_SYLLABUS_TAB,
    label: 'Syllabus',
    icon: { sf: { default: 'checklist', selected: 'checklist.checked' }, md: 'checklist' },
    render: () => <TeacherSyllabusScreen />,
  },
  {
    key: 'tests',
    label: 'Tests',
    icon: { sf: { default: 'list.clipboard', selected: 'list.clipboard.fill' }, md: 'assignment' },
    render: () => <TeacherTestsScreen />,
  },
  { ...PROFILE_TAB, render: () => <TeacherProfileScreen /> },
];

/**
 * Tuition login: dashboard, batches, people (students and teachers, switched
 * at the top), the Test Room (create and manage every test, includes saved PDFs),
 * and the profile.
 */
const TUITION_TABS: AppTab[] = [
  { key: 'home', label: 'Home', icon: HOME_ICON, render: () => <TuitionHomeScreen /> },
  {
    key: 'batches',
    label: 'Batches',
    icon: { sf: { default: 'square.grid.2x2', selected: 'square.grid.2x2.fill' }, md: 'grid_view' },
    render: () => <TuitionBatchesScreen />,
  },
  {
    key: 'people',
    label: 'People',
    icon: { sf: { default: 'person.3', selected: 'person.3.fill' }, md: 'groups' },
    render: () => <TuitionPeopleScreen />,
  },
  {
    key: 'tests',
    label: 'Tests',
    icon: { sf: { default: 'list.clipboard', selected: 'list.clipboard.fill' }, md: 'assignment' },
    // The same Test Room as teachers: create tests, saved PDFs, and each card's PDF, Smart PDF, result and retake options.
    render: () => <TeacherTestsScreen />,
  },
  { ...PROFILE_TAB, render: () => <TuitionProfileScreen /> },
];

/** Student login: their day, tests, syllabus roadmap and topic practice (past-year questions). */
const STUDENT_TABS: AppTab[] = [
  { key: 'home', label: 'Home', icon: HOME_ICON, render: () => <StudentHomeScreen /> },
  {
    key: 'tests',
    label: 'Tests',
    icon: { sf: { default: 'list.clipboard', selected: 'list.clipboard.fill' }, md: 'assignment' },
    render: () => <StudentTestsScreen />,
  },
  {
    key: 'syllabus',
    label: 'Syllabus',
    icon: { sf: { default: 'map', selected: 'map.fill' }, md: 'map' },
    render: () => <StudentRoadmapScreen />,
  },
  {
    key: PRACTICE_TAB,
    label: 'Practice',
    icon: { sf: { default: 'book', selected: 'book.fill' }, md: 'menu_book' },
    render: () => <StudentPracticeScreen />,
  },
  { ...PROFILE_TAB, render: () => <StudentProfileScreen /> },
];

export function tabsFor(role: Role): AppTab[] {
  return role === 'tuition' ? TUITION_TABS : role === 'student' ? STUDENT_TABS : TEACHER_TABS;
}
