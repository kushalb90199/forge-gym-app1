import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import type { User } from 'firebase/auth';
import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  Briefcase,
  CalendarCheck,
  CalendarDays,
  Check,
  Clock,
  CreditCard,
  Dumbbell,
  IndianRupee,
  Layers,
  LayoutDashboard,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Settings,
  Shield,
  Sun,
  UserCheck,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import { getTodayDayShort } from './data';
import {
  auth,
  clipStr,
  createAppNotification,
  db,
  DEFAULT_GYM_SETTINGS,
  formatShortDate,
  formatTime12,
  formatTimestampRelative,
  getAvatarInitials,
  getMembershipHealth,
  getMonthPrefix,
  getTodayHeaderLabel,
  getTodayStr,
  isSafeAvatarUrl,
  OWNER_EMAIL,
  ROLE_META,
  testConnection,
} from './firebase';
import type {
  AppNotification,
  AttendanceRecord,
  ClassBooking,
  ClientWorkoutDiet,
  GymClassRecord,
  GymPlan,
  GymSettings,
  UserProfile,
  UserRole,
} from './firebase';
import type { PaymentRecord } from './firebase';
import { AdminUsersSection } from './components/AdminUsersSection';
import { AttendanceSection } from './components/AttendanceSection';
import { ClassesSection } from './components/ClassesSection';
import { ClientPortal } from './components/ClientPortal';
import { ClientsSection } from './components/ClientsSection';
import { ForgeChatbot } from './components/ForgeChatbot';
import { LoginPage } from './components/LoginPage';
import { CountUp, PageTransition, ScrollReveal, TiltCard } from './components/MotionFX';
import { PaymentsSection } from './components/PaymentsSection';
import { PlansSection } from './components/PlansSection';
import { ProfileView } from './components/ProfileView';
import { QuickCheckInModal } from './components/QuickCheckInModal';
import { SettingsSection } from './components/SettingsSection';
import { SignupPage } from './components/SignupPage';
import { StaffSection } from './components/StaffSection';
import { TrainersSection } from './components/TrainersSection';
import { WorkoutDietSection } from './components/WorkoutDietSection';
import { attachNativeBackButton, initNativeShell, syncNativeStatusBar } from './native';

type PageId =
  | 'dashboard'
  | 'all-users'
  | 'clients'
  | 'staff'
  | 'trainers'
  | 'classes'
  | 'plans'
  | 'payments'
  | 'attendance'
  | 'settings'
  | 'workout-diet'
  | 'portal'
  | 'profile';

interface NavItem {
  id: PageId;
  label: string;
  icon: typeof LayoutDashboard;
}

const ROLE_NAV: Record<UserRole, NavItem[]> = {
  owner: [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'clients', label: 'Clients', icon: Users },
    { id: 'staff', label: 'Staff', icon: Briefcase },
    { id: 'trainers', label: 'Trainers', icon: Dumbbell },
    { id: 'classes', label: 'Classes', icon: CalendarDays },
    { id: 'plans', label: 'Plans', icon: Layers },
    { id: 'payments', label: 'Payments', icon: CreditCard },
    { id: 'attendance', label: 'Attendance', icon: CalendarCheck },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'profile', label: 'Profile', icon: UserCircle2 },
  ],
  admin: [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'all-users', label: 'All Users', icon: Shield },
    { id: 'clients', label: 'Clients', icon: Users },
    { id: 'staff', label: 'Staff', icon: Briefcase },
    { id: 'trainers', label: 'Trainers', icon: Dumbbell },
    { id: 'classes', label: 'Classes', icon: CalendarDays },
    { id: 'plans', label: 'Plans', icon: Layers },
    { id: 'payments', label: 'Payments', icon: CreditCard },
    { id: 'attendance', label: 'Attendance', icon: CalendarCheck },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'profile', label: 'Profile', icon: UserCircle2 },
  ],
  manager: [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'clients', label: 'Clients', icon: Users },
    { id: 'trainers', label: 'Trainers', icon: Dumbbell },
    { id: 'classes', label: 'Classes', icon: CalendarDays },
    { id: 'plans', label: 'Plans', icon: Layers },
    { id: 'payments', label: 'Payments', icon: CreditCard },
    { id: 'attendance', label: 'Attendance', icon: CalendarCheck },
    { id: 'profile', label: 'Profile', icon: UserCircle2 },
  ],
  coach: [
    { id: 'workout-diet', label: 'My Clients', icon: Dumbbell },
    { id: 'attendance', label: 'Attendance', icon: CalendarCheck },
    { id: 'classes', label: 'Classes', icon: CalendarDays },
    { id: 'profile', label: 'Profile', icon: UserCircle2 },
  ],
  client: [
    { id: 'portal', label: 'My Portal', icon: LayoutDashboard },
    { id: 'classes', label: 'Classes', icon: CalendarDays },
    { id: 'profile', label: 'Profile', icon: UserCircle2 },
  ],
};

function getDefaultPage(role: UserRole): PageId {
  if (role === 'coach') return 'workout-diet';
  if (role === 'client') return 'portal';
  return 'dashboard';
}

function getHashAuthView(): 'login' | 'signup' {
  return window.location.hash === '#/signup' ? 'signup' : 'login';
}

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    localStorage.getItem('forge-theme') === 'light' ? 'light' : 'dark',
  );
  const isLight = theme === 'light';

  const [authView, setAuthView] = useState<'login' | 'signup'>(getHashAuthView);
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const intendedRoleRef = useRef<UserRole | null>(null);
  const signupMetaRef = useRef<{ displayName: string } | null>(null);

  const [activePage, setActivePage] = useState<PageId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [coachClassFilter, setCoachClassFilter] = useState<string | null>(null);

  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Live Firestore collections (ZERO fake data)
  const [settings, setSettings] = useState<GymSettings>(DEFAULT_GYM_SETTINGS);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [plans, setPlans] = useState<GymPlan[]>([]);
  const [plansLoading, setPlansLoading] = useState(true);
  const [classes, setClasses] = useState<GymClassRecord[]>([]);
  const [classesLoading, setClassesLoading] = useState(true);
  const [bookings, setBookings] = useState<ClassBooking[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [paymentsLoading, setPaymentsLoading] = useState(true);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [attendanceLoading, setAttendanceLoading] = useState(true);
  const [clientPlans, setClientPlans] = useState<ClientWorkoutDiet[]>([]);
  const [clientPlansLoading, setClientPlansLoading] = useState(true);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const showToast = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3400);
  }, []);

  // Theme sync (also keeps native Android status bar icon polarity in sync)
  useEffect(() => {
    document.documentElement.classList.toggle('light', isLight);
    localStorage.setItem('forge-theme', theme);
    syncNativeStatusBar(isLight);
  }, [theme, isLight]);

  // Native Android shell init + hardware back button handling
  const backHandlerRef = useRef<() => boolean>(() => false);
  useEffect(() => {
    backHandlerRef.current = () => {
      if (notifOpen) {
        setNotifOpen(false);
        return true;
      }
      if (mobileMenuOpen) {
        setMobileMenuOpen(false);
        return true;
      }
      if (checkInOpen) {
        setCheckInOpen(false);
        return true;
      }
      if (profile) {
        const home = getDefaultPage(profile.role);
        if (activePage !== home) {
          setActivePage(home);
          return true;
        }
      } else if (authView === 'signup') {
        window.location.hash = '#/login';
        setAuthView('login');
        return true;
      }
      return false;
    };
  }, [notifOpen, mobileMenuOpen, checkInOpen, profile, activePage, authView]);

  useEffect(() => {
    initNativeShell(localStorage.getItem('forge-theme') === 'light');
    return attachNativeBackButton(() => backHandlerRef.current());
  }, []);

  // Hash route sync for separate Login & Signup pages
  useEffect(() => {
    const onHash = () => setAuthView(getHashAuthView());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Startup connectivity check
  useEffect(() => {
    void testConnection();
  }, []);

  const navigateAuthView = useCallback((view: 'login' | 'signup') => {
    const nextHash = view === 'signup' ? '#/signup' : '#/login';
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    setAuthView(view);
  }, []);

  // Auth listener & profile hydration with strict RBAC + Owner recovery
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async user => {
      if (!user) {
        setAuthUser(null);
        setProfile(null);
        setAuthReady(true);
        return;
      }

      const emailLower = (user.email || '').trim().toLowerCase();
      const isTrustedOwner = emailLower === OWNER_EMAIL.toLowerCase();
      const intendedRole = intendedRoleRef.current;
      intendedRoleRef.current = null;
      const signupMeta = signupMetaRef.current;
      signupMetaRef.current = null;

      try {
        const ref = doc(db, 'users', user.uid);
        const snap = await getDoc(ref);
        let resolved: UserProfile;

        if (!snap.exists()) {
          // Only allow creating a doc for self-signup Client or trusted Owner
          if (!isTrustedOwner && !signupMeta && intendedRole && intendedRole !== 'client') {
            await signOut(auth);
            setAuthUser(null);
            setProfile(null);
            setAuthError(
              `This account is not registered as ${ROLE_META[intendedRole].label}.`,
            );
            setAuthReady(true);
            return;
          }

          const displayName = clipStr(
            signupMeta?.displayName || user.displayName || emailLower.split('@')[0] || 'Member',
            80,
          );
          const newRole: UserRole = isTrustedOwner ? 'owner' : 'client';
          const payload = {
            uid: user.uid,
            displayName,
            name: displayName,
            email: emailLower,
            role: newRole,
            status: 'active' as const,
            approvalStatus: isTrustedOwner ? ('approved' as const) : ('pending' as const),
            photoDataUrl: '',
            phone: '',
            plan: '',
            planId: '',
            planPrice: 0,
            planStartDate: '',
            planExpiryDate: '',
            assignedCoachId: '',
            assignedCoachName: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(ref, payload);
          resolved = {
            uid: user.uid,
            displayName,
            name: displayName,
            email: emailLower,
            role: newRole,
            status: 'active',
            approvalStatus: isTrustedOwner ? 'approved' : 'pending',
            photoDataUrl: '',
            phone: '',
            plan: '',
            planId: '',
            planPrice: 0,
            planStartDate: '',
            planExpiryDate: '',
            assignedCoachId: '',
            assignedCoachName: '',
          };

          if (newRole === 'client') {
            void createAppNotification({
              type: 'signup',
              title: 'New Client Pending Approval',
              body: `${displayName} (${emailLower}) signed up and is waiting for approval.`,
              targetRoles: ['owner', 'admin', 'manager'],
            });
          }
        } else {
          const data = snap.data() as UserProfile;

          // Trusted Owner recovery
          if (isTrustedOwner && (data.role !== 'owner' || data.status === 'inactive')) {
            await updateDoc(ref, {
              role: 'owner',
              status: 'active',
              updatedAt: serverTimestamp(),
            });
            resolved = { ...data, role: 'owner', status: 'active' };
          } else {
            resolved = data;
          }
        }

        // Deactivated account guard
        if (!isTrustedOwner && resolved.status === 'inactive') {
          await signOut(auth);
          setAuthUser(null);
          setProfile(null);
          setAuthError('Your account has been deactivated. Please contact the gym Owner or Admin.');
          setAuthReady(true);
          return;
        }

        // Strict role tab match check
        if (intendedRole && !isTrustedOwner && resolved.role !== intendedRole) {
          await signOut(auth);
          setAuthUser(null);
          setProfile(null);
          setAuthError(`This account is not registered as ${ROLE_META[intendedRole].label}.`);
          setAuthReady(true);
          return;
        }
        if (intendedRole && isTrustedOwner && intendedRole !== 'owner') {
          await signOut(auth);
          setAuthUser(null);
          setProfile(null);
          setAuthError(`This account is registered as Owner, not ${ROLE_META[intendedRole].label}.`);
          setAuthReady(true);
          return;
        }

        setAuthError(null);
        setAuthUser(user);
        setProfile(resolved);
        setActivePage(prev => {
          const allowed = ROLE_NAV[resolved.role].map(n => n.id);
          return allowed.includes(prev) ? prev : getDefaultPage(resolved.role);
        });
      } catch (err) {
        console.error('Auth profile hydration failed:', err);
        setAuthError(err instanceof Error ? err.message : 'Unable to load your profile.');
        await signOut(auth);
        setAuthUser(null);
        setProfile(null);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, []);

  // Keep own profile live
  const uid = profile?.uid || '';
  const role = profile?.role || null;

  useEffect(() => {
    if (!uid || !authUser) return undefined;
    return onSnapshot(
      doc(db, 'users', uid),
      snap => {
        if (snap.exists()) {
          const next = snap.data() as UserProfile;
          if (next.email.toLowerCase() !== OWNER_EMAIL.toLowerCase() && next.status === 'inactive') {
            void signOut(auth);
            setAuthError('Your account was deactivated.');
            return;
          }
          setProfile(next);
        }
      },
      err => console.warn('Own profile sync error:', err),
    );
  }, [uid, authUser]);

  // Role-scoped Firestore listeners
  useEffect(() => {
    if (!uid || !role || !authUser) {
      return undefined;
    }

    const isOps = role === 'owner' || role === 'admin' || role === 'manager';
    const isCoachRole = role === 'coach';
    const unsubs: Array<() => void> = [];

    // 1. Settings
    unsubs.push(
      onSnapshot(
        doc(db, 'settings', 'gym'),
        snap => {
          setSettings(snap.exists() ? (snap.data() as GymSettings) : DEFAULT_GYM_SETTINGS);
          setSettingsLoading(false);
        },
        () => setSettingsLoading(false),
      ),
    );

    // 2. Plans
    unsubs.push(
      onSnapshot(
        query(collection(db, 'plans'), limit(100)),
        snap => {
          const list = snap.docs
            .map(d => d.data() as GymPlan)
            .sort((a, b) => a.price - b.price || a.name.localeCompare(b.name));
          setPlans(list);
          setPlansLoading(false);
        },
        () => setPlansLoading(false),
      ),
    );

    // 3. Classes
    unsubs.push(
      onSnapshot(
        query(collection(db, 'classes'), limit(200)),
        snap => {
          setClasses(snap.docs.map(d => d.data() as GymClassRecord));
          setClassesLoading(false);
        },
        () => setClassesLoading(false),
      ),
    );

    // 4. Users (strictly role-scoped to match firestore.rules!)
    if (isOps) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'users'), limit(500)),
          snap => {
            setUsers(snap.docs.map(d => d.data() as UserProfile));
            setUsersLoading(false);
          },
          () => setUsersLoading(false),
        ),
      );
    } else if (isCoachRole) {
      let coachClients: UserProfile[] = [];
      let coachList: UserProfile[] = [];
      const emit = () => {
        const merged = new Map<string, UserProfile>();
        for (const u of [...coachList, ...coachClients]) merged.set(u.uid, u);
        setUsers(Array.from(merged.values()));
        setUsersLoading(false);
      };
      unsubs.push(
        onSnapshot(
          query(collection(db, 'users'), where('role', '==', 'client'), where('assignedCoachId', '==', uid), limit(200)),
          snap => {
            coachClients = snap.docs.map(d => d.data() as UserProfile);
            emit();
          },
          () => setUsersLoading(false),
        ),
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'users'), where('role', '==', 'coach'), limit(100)),
          snap => {
            coachList = snap.docs.map(d => d.data() as UserProfile);
            emit();
          },
          () => setUsersLoading(false),
        ),
      );
    } else {
      // Client reads coach roster only (public coaching info)
      unsubs.push(
        onSnapshot(
          query(collection(db, 'users'), where('role', '==', 'coach'), limit(100)),
          snap => {
            setUsers(snap.docs.map(d => d.data() as UserProfile));
            setUsersLoading(false);
          },
          () => setUsersLoading(false),
        ),
      );
    }

    // 5. Bookings
    const bookingsQuery = isOps
      ? query(collection(db, 'bookings'), limit(500))
      : isCoachRole
        ? query(collection(db, 'bookings'), where('coachId', '==', uid), limit(200))
        : query(collection(db, 'bookings'), where('clientId', '==', uid), limit(100));
    unsubs.push(
      onSnapshot(
        bookingsQuery,
        snap => setBookings(snap.docs.map(d => d.data() as ClassBooking)),
        () => setBookings([]),
      ),
    );

    // 6. Payments
    if (isOps) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'payments'), limit(500)),
          snap => {
            setPayments(snap.docs.map(d => d.data() as PaymentRecord));
            setPaymentsLoading(false);
          },
          () => setPaymentsLoading(false),
        ),
      );
    } else if (role === 'client') {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'payments'), where('clientId', '==', uid), limit(200)),
          snap => {
            setPayments(snap.docs.map(d => d.data() as PaymentRecord));
            setPaymentsLoading(false);
          },
          () => setPaymentsLoading(false),
        ),
      );
    } else {
      unsubs.push(() => undefined);
    }

    // 7. Attendance
    if (isOps) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'attendance'), limit(500)),
          snap => {
            setAttendance(snap.docs.map(d => d.data() as AttendanceRecord));
            setAttendanceLoading(false);
          },
          () => setAttendanceLoading(false),
        ),
      );
    } else if (isCoachRole) {
      let byAssigned: AttendanceRecord[] = [];
      let byMarked: AttendanceRecord[] = [];
      const emit = () => {
        const merged = new Map<string, AttendanceRecord>();
        for (const r of [...byAssigned, ...byMarked]) merged.set(r.id, r);
        setAttendance(Array.from(merged.values()));
        setAttendanceLoading(false);
      };
      unsubs.push(
        onSnapshot(
          query(collection(db, 'attendance'), where('assignedCoachId', '==', uid), limit(300)),
          snap => {
            byAssigned = snap.docs.map(d => d.data() as AttendanceRecord);
            emit();
          },
          () => setAttendanceLoading(false),
        ),
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'attendance'), where('markedBy', '==', uid), limit(300)),
          snap => {
            byMarked = snap.docs.map(d => d.data() as AttendanceRecord);
            emit();
          },
          () => setAttendanceLoading(false),
        ),
      );
    } else {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'attendance'), where('clientId', '==', uid), limit(200)),
          snap => {
            setAttendance(snap.docs.map(d => d.data() as AttendanceRecord));
            setAttendanceLoading(false);
          },
          () => setAttendanceLoading(false),
        ),
      );
    }

    // 8. Client Workout & Diet Plans
    if (isOps) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'clientPlans'), limit(300)),
          snap => {
            setClientPlans(snap.docs.map(d => d.data() as ClientWorkoutDiet));
            setClientPlansLoading(false);
          },
          () => setClientPlansLoading(false),
        ),
      );
    } else if (isCoachRole) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'clientPlans'), where('coachId', '==', uid), limit(200)),
          snap => {
            setClientPlans(snap.docs.map(d => d.data() as ClientWorkoutDiet));
            setClientPlansLoading(false);
          },
          () => setClientPlansLoading(false),
        ),
      );
    } else {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'clientPlans'), where('clientId', '==', uid), limit(5)),
          snap => {
            setClientPlans(snap.docs.map(d => d.data() as ClientWorkoutDiet));
            setClientPlansLoading(false);
          },
          () => setClientPlansLoading(false),
        ),
      );
    }

    // 9. Notifications (real only)
    const notifQuery = isOps
      ? query(collection(db, 'notifications'), limit(80))
      : query(collection(db, 'notifications'), where('targetUid', '==', uid), limit(50));
    unsubs.push(
      onSnapshot(
        notifQuery,
        snap => {
          const sorted = snap.docs
            .map(d => d.data() as AppNotification)
            .filter(n => {
              if (n.targetUid && n.targetUid === uid) return true;
              return n.targetRoles.includes(role);
            })
            .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
          setNotifications(sorted);
        },
        () => setNotifications([]),
      ),
    );

    return () => {
      for (const fn of unsubs) fn();
    };
  }, [uid, role, authUser]);

  const handleLogout = async () => {
    setNotifOpen(false);
    setMobileMenuOpen(false);
    await signOut(auth);
    setProfile(null);
    setUsers([]);
    setPlans([]);
    setClasses([]);
    setBookings([]);
    setPayments([]);
    setAttendance([]);
    setClientPlans([]);
    setNotifications([]);
    navigateAuthView('login');
  };

  // Derived real metrics
  const coaches = useMemo(
    () => users.filter(u => u.role === 'coach' && (u.status || 'active') === 'active'),
    [users],
  );
  const clients = useMemo(
    () => users.filter(u => u.role === 'client'),
    [users],
  );
  const coachAssignedClients = useMemo(
    () => (profile?.role === 'coach' ? clients.filter(c => c.assignedCoachId === profile.uid) : []),
    [clients, profile],
  );

  const todayStr = getTodayStr();
  const monthPrefix = getMonthPrefix(todayStr);
  const todayDayShort = getTodayDayShort();

  const liveInGymCount = useMemo(
    () => attendance.filter(a => a.date === todayStr && a.currentlyIn).length,
    [attendance, todayStr],
  );

  const presentTodayCount = useMemo(
    () => attendance.filter(a => a.date === todayStr && a.status === 'Present').length,
    [attendance, todayStr],
  );

  const todayCollection = useMemo(
    () => payments.filter(p => p.date === todayStr).reduce((s, p) => s + p.amount, 0),
    [payments, todayStr],
  );

  const monthCollection = useMemo(
    () => payments.filter(p => p.date.startsWith(monthPrefix)).reduce((s, p) => s + p.amount, 0),
    [payments, monthPrefix],
  );

  const totalRevenue = useMemo(
    () => payments.reduce((s, p) => s + p.amount, 0),
    [payments],
  );

  const activeMembersCount = useMemo(
    () =>
      clients.filter(c => {
        const h = getMembershipHealth(c.planExpiryDate, c.approvalStatus);
        return h === 'active' || h === 'expiring';
      }).length,
    [clients],
  );

  const pendingApprovalsCount = useMemo(
    () =>
      clients.filter(c => getMembershipHealth(c.planExpiryDate, c.approvalStatus) === 'pending').length,
    [clients],
  );

  const todayClasses = useMemo(
    () =>
      classes
        .filter(c => c.day === 'Daily' || c.day === todayDayShort)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [classes, todayDayShort],
  );

  const recentMembers = useMemo(
    () =>
      [...clients]
        .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0))
        .slice(0, 6),
    [clients],
  );

  const recentCheckIns = useMemo(
    () =>
      attendance
        .filter(a => a.date === todayStr)
        .sort((a, b) => (b.updatedAt?.toMillis() || 0) - (a.updatedAt?.toMillis() || 0))
        .slice(0, 6),
    [attendance, todayStr],
  );

  const unreadCount = useMemo(() => {
    if (!profile) return 0;
    return notifications.filter(n => !(n.readBy || []).includes(profile.uid)).length;
  }, [notifications, profile]);

  const markAllNotificationsRead = async () => {
    if (!profile) return;
    const unread = notifications.filter(n => !(n.readBy || []).includes(profile.uid));
    if (unread.length === 0) return;
    try {
      const batch = writeBatch(db);
      for (const n of unread) {
        batch.update(doc(db, 'notifications', n.id), {
          readBy: arrayUnion(profile.uid),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      showToast('All notifications marked as read.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update notifications.', 'error');
    }
  };

  // Loading gate
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#09090B] text-zinc-100 grid place-items-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-[#C6FF3E]" />
          <p className="text-xs font-bold tracking-widest uppercase text-zinc-500">
            Loading {settings.gymName || 'FORGE'}...
          </p>
        </div>
      </div>
    );
  }

  // Separate Auth Pages
  if (!authUser || !profile) {
    if (authView === 'signup') {
      return (
        <SignupPage
          isLight={isLight}
          gymName={settings.gymName || 'FORGE'}
          onToggleTheme={() => setTheme(t => (t === 'dark' ? 'light' : 'dark'))}
          onSignupMeta={meta => {
            signupMetaRef.current = meta;
          }}
          onRoleLoginIntent={r => {
            intendedRoleRef.current = r;
          }}
          onGoToLogin={() => navigateAuthView('login')}
        />
      );
    }

    return (
      <LoginPage
        isLight={isLight}
        gymName={settings.gymName || 'FORGE'}
        externalError={authError}
        onClearExternalError={() => setAuthError(null)}
        onToggleTheme={() => setTheme(t => (t === 'dark' ? 'light' : 'dark'))}
        onRoleLoginIntent={r => {
          intendedRoleRef.current = r;
        }}
        onGoToSignup={() => navigateAuthView('signup')}
      />
    );
  }

  const navItems = ROLE_NAV[profile.role];
  const isOpsRole = profile.role === 'owner' || profile.role === 'admin' || profile.role === 'manager';
  const canManageStaff = profile.role === 'owner' || profile.role === 'admin';
  const gymDisplayName = settings.gymName || 'FORGE';
  const hasLogo = isSafeAvatarUrl(settings.logoDataUrl);

  const renderBrand = () => (
    <div className="flex items-center gap-3">
      {hasLogo ? (
        <img
          src={settings.logoDataUrl}
          alt={gymDisplayName}
          className="w-10 h-10 rounded-xl object-cover border border-white/[0.12] shrink-0"
        />
      ) : (
        <div className="w-10 h-10 rounded-xl bg-[#C6FF3E] grid place-items-center shrink-0">
          <Dumbbell className="w-5 h-5 text-black" strokeWidth={2.6} />
        </div>
      )}
      <div className="min-w-0">
        <div className="font-display text-2xl leading-none tracking-wide truncate">
          {gymDisplayName.toUpperCase()}
          <span className="text-[#C6FF3E]">.</span>
        </div>
        <div className="text-[9px] tracking-[0.3em] text-zinc-500 font-bold mt-0.5 truncate">
          {ROLE_META[profile.role].label.toUpperCase()} PORTAL
        </div>
      </div>
    </div>
  );

  const renderDashboard = () => (
    <div className="space-y-6">
      {/* Real Hero Banner */}
      <div className="on-photo relative rounded-[28px] overflow-hidden border border-white/[0.08] p-6 sm:p-8 min-h-[200px] flex flex-col justify-between">
        <img
          src="https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=1600&q=85"
          alt="Modern gym floor"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/70 to-black/40" />

        <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/55 border border-white/15 text-[11px] font-bold text-[#C6FF3E]">
              <span className="w-2 h-2 rounded-full bg-[#C6FF3E] animate-pulse" />
              {liveInGymCount} Checked In Right Now
            </span>
            <h1 className="photo-title font-display text-4xl sm:text-5xl text-white leading-none mt-4">
              {gymDisplayName.toUpperCase()} <span className="text-[#C6FF3E]">OVERVIEW</span>
            </h1>
            <p className="text-sm text-zinc-300 mt-2 max-w-xl">
              Real-time metrics straight from your live database. No demo numbers or placeholders.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setCheckInOpen(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C6FF3E] text-black text-xs font-extrabold hover:bg-[#D4FF6B] transition"
            >
              <LogIn className="w-4 h-4" /> Quick Check-In
            </button>
            <button
              type="button"
              onClick={() => setActivePage('clients')}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-black/60 border border-white/20 text-white text-xs font-bold hover:bg-black/80 transition"
            >
              <Users className="w-4 h-4 text-[#C6FF3E]" /> Clients ({clients.length})
            </button>
          </div>
        </div>
      </div>

      {/* Real KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Active Members</p>
          <p className="font-display text-4xl mt-2 text-emerald-400">
            <CountUp value={activeMembersCount} />
          </p>
          <p className="text-[11px] text-zinc-500 mt-1">{clients.length} total clients</p>
        </TiltCard>

        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Pending Approval</p>
          <p className="font-display text-4xl mt-2 text-amber-300">
            <CountUp value={pendingApprovalsCount} />
          </p>
          <p className="text-[11px] text-zinc-500 mt-1">New sign-ups</p>
        </TiltCard>

        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Present Today</p>
          <p className="font-display text-4xl mt-2">
            <CountUp value={presentTodayCount} />
          </p>
          <p className="text-[11px] text-zinc-500 mt-1">{liveInGymCount} in gym now</p>
        </TiltCard>

        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Today Collection</p>
          <p className="font-display text-3xl mt-2 text-[#C6FF3E]">
            ₹<CountUp value={todayCollection} />
          </p>
          <p className="text-[11px] text-zinc-500 mt-1">{formatShortDate(todayStr)}</p>
        </TiltCard>

        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Month Collection</p>
          <p className="font-display text-3xl mt-2">
            ₹<CountUp value={monthCollection} />
          </p>
          <p className="text-[11px] text-zinc-500 mt-1">
            {payments.filter(p => p.date.startsWith(monthPrefix)).length} payments
          </p>
        </TiltCard>

        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Total Revenue</p>
          <p className="font-display text-3xl mt-2 text-emerald-400">
            ₹<CountUp value={totalRevenue} />
          </p>
          <p className="text-[11px] text-zinc-500 mt-1">{payments.length} transactions</p>
        </TiltCard>
      </div>

      {/* Today's Classes, Recent Check-Ins & Recent Members */}
      <div className="grid lg:grid-cols-3 gap-5">
        <ScrollReveal>
          <div className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5 h-full">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="font-display text-2xl tracking-wide flex items-center gap-2">
                <CalendarDays className="w-5 h-5 text-[#C6FF3E]" /> TODAY&apos;S CLASSES
              </h2>
              <button
                type="button"
                onClick={() => setActivePage('classes')}
                className="text-[11px] font-bold text-[#C6FF3E] hover:underline"
              >
                View all
              </button>
            </div>
            {todayClasses.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/[0.12] p-8 text-center">
                <p className="text-xs font-bold">No classes scheduled today</p>
                <p className="text-[11px] text-zinc-500 mt-1">Add classes under the Classes tab.</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {todayClasses.slice(0, 5).map(c => (
                  <div
                    key={c.id}
                    className="rounded-2xl border border-white/[0.07] bg-white/[0.03] px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold truncate">{c.name}</p>
                      <p className="text-[11px] text-zinc-500 mt-0.5 flex items-center gap-1.5">
                        <Clock className="w-3 h-3" /> {formatTime12(c.startTime)} · {c.coachName || 'TBD'}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-[#C6FF3E]/12 border border-[#C6FF3E]/25 text-[#C6FF3E] text-[10px] font-bold shrink-0">
                      {c.bookedCount || 0}/{c.capacity}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </ScrollReveal>

        <ScrollReveal delay={0.05}>
          <div className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5 h-full">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="font-display text-2xl tracking-wide flex items-center gap-2">
                <CalendarCheck className="w-5 h-5 text-[#C6FF3E]" /> CHECK-INS TODAY
              </h2>
              <button
                type="button"
                onClick={() => setActivePage('attendance')}
                className="text-[11px] font-bold text-[#C6FF3E] hover:underline"
              >
                Attendance
              </button>
            </div>
            {recentCheckIns.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/[0.12] p-8 text-center">
                <p className="text-xs font-bold">No check-ins yet today</p>
                <p className="text-[11px] text-zinc-500 mt-1">Use Quick Check-In to log arrivals.</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {recentCheckIns.map(rec => (
                  <div
                    key={rec.id}
                    className="rounded-2xl border border-white/[0.07] bg-white/[0.03] px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold truncate">{rec.clientName}</p>
                      <p className="text-[11px] text-zinc-500 mt-0.5">
                        {rec.checkInTime ? `In ${rec.checkInTime}` : rec.status}
                        {rec.checkOutTime ? ` · Out ${rec.checkOutTime}` : ''}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${
                        rec.currentlyIn
                          ? 'bg-[#C6FF3E]/15 border-[#C6FF3E]/30 text-[#C6FF3E]'
                          : rec.status === 'Present'
                            ? 'bg-emerald-400/15 border-emerald-400/25 text-emerald-300'
                            : 'bg-red-400/15 border-red-400/25 text-red-300'
                      }`}
                    >
                      {rec.currentlyIn ? 'In Gym' : rec.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </ScrollReveal>

        <ScrollReveal delay={0.1}>
          <div className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5 h-full">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="font-display text-2xl tracking-wide flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-[#C6FF3E]" /> RECENT MEMBERS
              </h2>
              <button
                type="button"
                onClick={() => setActivePage('clients')}
                className="text-[11px] font-bold text-[#C6FF3E] hover:underline"
              >
                Manage
              </button>
            </div>
            {recentMembers.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/[0.12] p-8 text-center">
                <p className="text-xs font-bold">No members registered yet</p>
                <p className="text-[11px] text-zinc-500 mt-1">New client sign-ups appear here live.</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {recentMembers.map(m => {
                  const h = getMembershipHealth(m.planExpiryDate, m.approvalStatus);
                  return (
                    <div
                      key={m.uid}
                      className="rounded-2xl border border-white/[0.07] bg-white/[0.03] px-4 py-3 flex items-center gap-3"
                    >
                      {isSafeAvatarUrl(m.photoDataUrl) ? (
                        <img
                          src={m.photoDataUrl}
                          alt={m.displayName}
                          className="w-9 h-9 rounded-full object-cover border border-white/[0.1] shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-[#C6FF3E] text-black font-extrabold text-[11px] grid place-items-center shrink-0">
                          {getAvatarInitials(m.name || m.displayName)}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold truncate">{m.name || m.displayName}</p>
                        <p className="text-[11px] text-zinc-500 truncate">
                          {h === 'pending'
                            ? 'Pending Approval'
                            : m.plan || m.email}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${
                          h === 'pending'
                            ? 'bg-amber-400/15 border-amber-400/25 text-amber-300'
                            : h === 'active'
                              ? 'bg-emerald-400/15 border-emerald-400/25 text-emerald-300'
                              : h === 'expiring'
                                ? 'bg-orange-400/15 border-orange-400/30 text-orange-300'
                                : 'bg-red-400/15 border-red-400/25 text-red-300'
                        }`}
                      >
                        {h === 'pending' ? 'Pending' : h === 'active' ? 'Active' : h === 'expiring' ? 'Expiring' : 'Expired'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </ScrollReveal>
      </div>

      {/* Quick Revenue Hint */}
      {payments.length === 0 && (
        <div className="rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#C6FF3E]/12 text-[#C6FF3E] grid place-items-center shrink-0">
              <IndianRupee className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold">No payments recorded yet</p>
              <p className="text-xs text-zinc-500">
                Record real client payments in INR to populate your revenue totals and receipts.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActivePage('payments')}
            className="px-4 py-2 rounded-xl bg-[#C6FF3E] text-black text-xs font-extrabold hover:bg-[#D4FF6B]"
          >
            Go to Payments
          </button>
        </div>
      )}
    </div>
  );

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return renderDashboard();
      case 'all-users':
        return (
          <AdminUsersSection
            currentUser={profile}
            users={users}
            loading={usersLoading}
            showToast={showToast}
          />
        );
      case 'clients':
        return (
          <ClientsSection
            users={users}
            plans={plans}
            payments={payments}
            loading={usersLoading}
            canEdit={isOpsRole}
            showToast={showToast}
          />
        );
      case 'staff':
        return (
          <StaffSection
            currentUser={profile}
            users={users}
            loading={usersLoading}
            showToast={showToast}
          />
        );
      case 'trainers':
        return (
          <TrainersSection
            users={users}
            classes={classes}
            loading={usersLoading}
            canManageStaff={canManageStaff}
            onGoToStaff={() => setActivePage('staff')}
            onViewCoachClasses={coachUid => {
              setCoachClassFilter(coachUid);
              setActivePage('classes');
            }}
          />
        );
      case 'classes':
        return (
          <ClassesSection
            currentUser={profile}
            classes={classes}
            bookings={bookings}
            coaches={coaches}
            loading={classesLoading}
            initialCoachFilter={coachClassFilter}
            onClearCoachFilter={() => setCoachClassFilter(null)}
            showToast={showToast}
          />
        );
      case 'plans':
        return (
          <PlansSection
            plans={plans}
            loading={plansLoading}
            showToast={showToast}
          />
        );
      case 'payments':
        return (
          <PaymentsSection
            currentUser={profile}
            clients={clients}
            plans={plans}
            payments={payments}
            settings={settings}
            loading={paymentsLoading}
            canRecord={isOpsRole}
            canDelete={profile.role === 'owner' || profile.role === 'admin'}
            showOverallTotal={profile.role === 'owner' || profile.role === 'admin'}
            showToast={showToast}
          />
        );
      case 'attendance':
        return (
          <AttendanceSection
            currentUser={profile}
            clients={profile.role === 'coach' ? coachAssignedClients : clients}
            attendance={attendance}
            loading={attendanceLoading}
            subtitle={
              profile.role === 'coach'
                ? 'Showing only clients assigned to you.'
                : 'Check clients in/out with live timestamps or mark Present/Absent for today.'
            }
            showToast={showToast}
          />
        );
      case 'settings':
        return (
          <SettingsSection
            key={settings.updatedAt?.toMillis() || 'gym'}
            currentUser={profile}
            settings={settings}
            loading={settingsLoading}
            showToast={showToast}
          />
        );
      case 'workout-diet':
        return (
          <WorkoutDietSection
            coach={profile}
            clients={coachAssignedClients}
            clientPlans={clientPlans}
            loading={usersLoading || clientPlansLoading}
            showToast={showToast}
          />
        );
      case 'portal':
        return (
          <ClientPortal
            profile={profile}
            plans={plans}
            payments={payments}
            attendance={attendance}
            clientPlan={clientPlans.find(p => p.clientId === profile.uid) || null}
            coaches={coaches}
            loading={paymentsLoading || attendanceLoading || plansLoading}
            onOpenProfile={() => setActivePage('profile')}
            onOpenClasses={() => setActivePage('classes')}
            showToast={showToast}
          />
        );
      case 'profile':
        return (
          <ProfileView
            profile={profile}
            onProfileUpdated={next => setProfile(next)}
            onLogout={() => void handleLogout()}
            showToast={showToast}
          />
        );
      default:
        return renderDashboard();
    }
  };

  return (
    <div className="forge-shell min-h-screen bg-[#09090B] text-zinc-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-[252px] shrink-0 flex-col border-r border-white/[0.07] bg-[#0E0E10] sticky top-0 h-screen p-5">
        <div className="pb-6 border-b border-white/[0.07]">{renderBrand()}</div>

        <nav className="mt-5 flex-1 overflow-y-auto space-y-1">
          {navItems.map(item => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActivePage(item.id);
                  if (item.id !== 'classes') setCoachClassFilter(null);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-bold transition ${
                  active
                    ? 'bg-[#C6FF3E] text-black shadow-[0_6px_18px_-6px_rgba(198,255,62,0.5)]'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={active ? 2.5 : 2} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="pt-4 mt-4 border-t border-white/[0.07]">
          <button
            type="button"
            onClick={() => setActivePage('profile')}
            className="w-full flex items-center gap-3 p-2 rounded-2xl hover:bg-white/[0.05] transition text-left"
          >
            {isSafeAvatarUrl(profile.photoDataUrl) ? (
              <img
                src={profile.photoDataUrl}
                alt={profile.displayName}
                className="w-9 h-9 rounded-full object-cover border border-white/[0.12] shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-[#C6FF3E] text-black font-extrabold text-xs grid place-items-center shrink-0">
                {getAvatarInitials(profile.name || profile.displayName)}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold truncate">{profile.name || profile.displayName}</p>
              <p className="text-[10px] text-zinc-500 uppercase tracking-wider font-bold">
                {ROLE_META[profile.role].label}
              </p>
            </div>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <div
              className="fixed inset-0 bg-black/70 backdrop-blur-sm"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.22 }}
              className="forge-drawer-safe relative z-10 w-[264px] bg-[#0E0E10] border-r border-white/[0.08] p-5 flex flex-col h-full"
            >
              <div className="flex items-center justify-between pb-5 border-b border-white/[0.07]">
                {renderBrand()}
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                  className="w-8 h-8 rounded-lg border border-white/[0.1] grid place-items-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="mt-4 flex-1 overflow-y-auto space-y-1">
                {navItems.map(item => {
                  const Icon = item.icon;
                  const active = activePage === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActivePage(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-bold transition ${
                        active
                          ? 'bg-[#C6FF3E] text-black'
                          : 'text-zinc-400 hover:bg-white/[0.05]'
                      }`}
                    >
                      <Icon className="w-[18px] h-[18px] shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header */}
        <header className="forge-header forge-safe-top sticky top-0 z-30 border-b border-white/[0.07] bg-[#09090B]/90 backdrop-blur-md px-4 sm:px-7 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="md:hidden w-9 h-9 rounded-xl border border-white/[0.1] bg-white/[0.04] grid place-items-center shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <p className="text-xs font-extrabold tracking-wide truncate">
                {getTodayHeaderLabel()}
              </p>
              <p className="text-[11px] text-zinc-500 hidden sm:block truncate">
                {gymDisplayName} · {ROLE_META[profile.role].label} Dashboard
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isOpsRole && (
              <button
                type="button"
                onClick={() => setCheckInOpen(true)}
                className="hidden sm:flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C6FF3E] text-black text-xs font-extrabold hover:bg-[#D4FF6B] transition"
              >
                <LogIn className="w-3.5 h-3.5" /> Check-In
              </button>
            )}

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen(o => !o)}
                aria-label="Notifications"
                className="w-9 h-9 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.09] grid place-items-center relative transition"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#C6FF3E] text-black text-[10px] font-extrabold grid place-items-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.96 }}
                    transition={{ duration: 0.16 }}
                    className="absolute right-0 mt-2 w-[320px] max-w-[calc(100vw-2rem)] rounded-2xl border border-white/[0.1] bg-[#141416] shadow-2xl overflow-hidden z-50"
                  >
                    <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-2">
                      <p className="text-xs font-extrabold uppercase tracking-wider">Notifications</p>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() => void markAllNotificationsRead()}
                          className="text-[11px] font-bold text-[#C6FF3E] hover:underline flex items-center gap-1"
                        >
                          <Check className="w-3 h-3" /> Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-white/[0.06]">
                      {notifications.length === 0 ? (
                        <div className="p-6 text-center text-xs text-zinc-500">
                          No notifications yet.
                        </div>
                      ) : (
                        notifications.slice(0, 20).map(n => {
                          const isRead = (n.readBy || []).includes(profile.uid);
                          return (
                            <div
                              key={n.id}
                              className={`px-4 py-3 ${isRead ? 'opacity-65' : 'bg-[#C6FF3E]/[0.04]'}`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-bold">{n.title}</p>
                                {!isRead && (
                                  <span className="w-2 h-2 rounded-full bg-[#C6FF3E] shrink-0 mt-1" />
                                )}
                              </div>
                              <p className="text-[11px] text-zinc-400 mt-0.5 leading-relaxed">
                                {n.body}
                              </p>
                              <p className="text-[10px] text-zinc-500 mt-1">
                                {formatTimestampRelative(n.createdAt)}
                              </p>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <button
              type="button"
              onClick={() => setTheme(t => (t === 'dark' ? 'light' : 'dark'))}
              aria-label={isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
              className="forge-theme-toggle w-9 h-9 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.09] grid place-items-center transition"
            >
              {isLight ? (
                <Moon className="w-4 h-4" />
              ) : (
                <Sun className="w-4 h-4 text-[#FDE047]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleLogout()}
              aria-label="Log out"
              title="Log out"
              className="h-9 px-3 rounded-xl border border-red-400/25 bg-red-400/10 text-red-300 hover:bg-red-400/20 text-xs font-bold flex items-center gap-1.5 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Log Out</span>
            </button>
          </div>
        </header>

        {/* Active View */}
        <main className="flex-1 p-4 sm:p-7 pb-24 md:pb-10 max-w-[1440px] w-full mx-auto">
          <PageTransition pageKey={activePage}>{renderPage()}</PageTransition>
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="forge-mobile-nav forge-safe-bottom md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-white/[0.08] bg-[#0E0E10]/95 backdrop-blur-md flex items-center justify-around py-2 px-1">
        {navItems.slice(0, 5).map(item => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActivePage(item.id)}
              className={`flex flex-col items-center gap-1 px-2.5 py-1 rounded-xl text-[10px] font-bold ${
                active ? 'text-[#C6FF3E]' : 'text-zinc-500'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-[60px]">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Quick Check-In Modal */}
      {checkInOpen && isOpsRole && (
        <QuickCheckInModal
          currentUser={profile}
          clients={clients}
          attendance={attendance}
          onClose={() => setCheckInOpen(false)}
          showToast={showToast}
        />
      )}

      {/* Live Chatbot */}
      <ForgeChatbot
        isLight={isLight}
        settings={settings}
        plans={plans}
        coaches={coaches}
        classes={classes}
        liveInGymCount={liveInGymCount}
        memberCount={clients.length}
      />

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className={`fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[80] px-4 py-2.5 rounded-xl border text-xs font-bold shadow-xl ${
              toast.type === 'error'
                ? 'bg-red-950/95 border-red-400/40 text-red-200'
                : 'bg-[#18181B]/95 border-[#C6FF3E]/40 text-[#C6FF3E]'
            }`}
          >
            {toast.msg}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
