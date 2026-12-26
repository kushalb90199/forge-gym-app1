import { useMemo, useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  AlertCircle,
  CalendarCheck,
  CalendarDays,
  Clock,
  CreditCard,
  Dumbbell,
  IndianRupee,
  Layers,
  Loader2,
  LogIn,
  LogOut,
  User,
  UserCheck,
  UtensilsCrossed,
} from 'lucide-react';
import {
  clipStr,
  db,
  formatShortDate,
  getDaysLeft,
  getMembershipHealth,
  getMonthPrefix,
  getNowTimeLabel,
  getTodayHeaderLabel,
  getTodayStr,
} from '../firebase';
import type {
  AttendanceRecord,
  ClientWorkoutDiet,
  GymPlan,
  MembershipHealth,
  PaymentRecord,
  UserProfile,
} from '../firebase';
import { ScrollReveal, TiltCard } from './MotionFX';

interface ClientPortalProps {
  profile: UserProfile;
  plans: GymPlan[];
  payments: PaymentRecord[];
  attendance: AttendanceRecord[];
  clientPlan: ClientWorkoutDiet | null;
  coaches: UserProfile[];
  loading: boolean;
  onOpenProfile: () => void;
  onOpenClasses: () => void;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}

const HEALTH_STYLE: Record<MembershipHealth, { label: string; badge: string; text: string }> = {
  active: {
    label: 'Active',
    badge: 'bg-emerald-400/15 text-emerald-300 border-emerald-400/25',
    text: 'text-emerald-400',
  },
  expiring: {
    label: 'Expiring Soon',
    badge: 'bg-orange-400/15 text-orange-300 border-orange-400/30',
    text: 'text-orange-400',
  },
  expired: {
    label: 'Expired',
    badge: 'bg-red-400/15 text-red-300 border-red-400/25',
    text: 'text-red-400',
  },
  pending: {
    label: 'Pending Approval',
    badge: 'bg-amber-400/15 text-amber-300 border-amber-400/25',
    text: 'text-amber-300',
  },
  rejected: {
    label: 'Rejected',
    badge: 'bg-red-400/15 text-red-300 border-red-400/25',
    text: 'text-red-300',
  },
  none: {
    label: 'No Active Plan',
    badge: 'bg-white/[0.06] text-zinc-300 border-white/[0.1]',
    text: 'text-zinc-400',
  },
};

export function ClientPortal({
  profile,
  plans,
  payments,
  attendance,
  clientPlan,
  coaches,
  loading,
  onOpenProfile,
  onOpenClasses,
  showToast,
}: ClientPortalProps) {
  const [checkBusy, setCheckBusy] = useState(false);

  const todayStr = getTodayStr();
  const health = getMembershipHealth(profile.planExpiryDate, profile.approvalStatus);
  const daysLeft = getDaysLeft(profile.planExpiryDate);
  const style = HEALTH_STYLE[health];
  const monthPrefix = getMonthPrefix(todayStr);

  const todayAttendance = attendance.find(a => a.date === todayStr) || null;
  const isCurrentlyIn = Boolean(todayAttendance?.currentlyIn);

  const monthAttendance = useMemo(
    () =>
      attendance
        .filter(a => a.date.startsWith(monthPrefix))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [attendance, monthPrefix],
  );

  const presentDays = monthAttendance.filter(a => a.status === 'Present').length;
  const absentDays = monthAttendance.filter(a => a.status === 'Absent').length;

  const sortedPayments = useMemo(
    () =>
      [...payments].sort(
        (a, b) =>
          (b.date || '').localeCompare(a.date || '') ||
          (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0),
      ),
    [payments],
  );

  const totalPaid = sortedPayments.reduce((sum, p) => sum + p.amount, 0);
  const pendingDue = Math.max(0, (profile.planPrice || 0) - totalPaid);

  const hasWorkoutOrDiet = Boolean(
    clientPlan && (clientPlan.workout.trim().length > 0 || clientPlan.diet.trim().length > 0),
  );
  const assignedCoach = coaches.find(c => c.uid === profile.assignedCoachId) || null;
  const coachName =
    assignedCoach?.name || assignedCoach?.displayName || profile.assignedCoachName || clientPlan?.coachName || '';

  const handleSelfCheckInOut = async () => {
    const docId = `${profile.uid}_${todayStr}`;
    const nowLabel = getNowTimeLabel();
    setCheckBusy(true);
    try {
      if (todayAttendance) {
        if (isCurrentlyIn) {
          await updateDoc(doc(db, 'attendance', docId), {
            status: 'Present',
            checkOutTime: nowLabel,
            currentlyIn: false,
            markedBy: profile.uid,
            markedByName: clipStr(profile.name || profile.displayName, 80),
            assignedCoachId: profile.assignedCoachId || '',
            updatedAt: serverTimestamp(),
          });
          showToast(`Checked out at ${nowLabel}. Great session!`, 'success');
        } else {
          await updateDoc(doc(db, 'attendance', docId), {
            status: 'Present',
            checkInTime: nowLabel,
            checkOutTime: '',
            currentlyIn: true,
            markedBy: profile.uid,
            markedByName: clipStr(profile.name || profile.displayName, 80),
            assignedCoachId: profile.assignedCoachId || '',
            updatedAt: serverTimestamp(),
          });
          showToast(`Checked in at ${nowLabel}. Have a strong workout!`, 'success');
        }
      } else {
        await setDoc(doc(db, 'attendance', docId), {
          id: docId,
          clientId: profile.uid,
          clientName: clipStr(profile.name || profile.displayName, 80),
          date: todayStr,
          status: 'Present',
          checkInTime: nowLabel,
          checkOutTime: '',
          currentlyIn: true,
          markedBy: profile.uid,
          markedByName: clipStr(profile.name || profile.displayName, 80),
          assignedCoachId: profile.assignedCoachId || '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast(`Checked in at ${nowLabel}. Have a strong workout!`, 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update check-in status.', 'error');
    } finally {
      setCheckBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold tracking-[0.22em] text-zinc-500 uppercase">
            Client Portal · {getTodayHeaderLabel()}
          </p>
          <h1 className="font-display text-4xl sm:text-5xl tracking-wide leading-none mt-1">
            HI,{' '}
            <span className="text-[#C6FF3E]">
              {(profile.name || profile.displayName).split(' ')[0].toUpperCase()}
            </span>
          </h1>
          <p className="text-sm text-zinc-500 mt-2">
            Your membership status, self check-in, coach plan, attendance, and payment history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={checkBusy}
            onClick={() => void handleSelfCheckInOut()}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold transition disabled:opacity-60 ${
              isCurrentlyIn
                ? 'bg-orange-400 text-black hover:bg-orange-300'
                : 'bg-[#C6FF3E] text-black hover:bg-[#D4FF6B]'
            }`}
          >
            {checkBusy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : isCurrentlyIn ? (
              <LogOut className="w-4 h-4" />
            ) : (
              <LogIn className="w-4 h-4" />
            )}
            {isCurrentlyIn ? 'Check Out' : 'Check In Now'}
          </button>
          <button
            type="button"
            onClick={onOpenClasses}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.09] text-xs font-bold transition"
          >
            <CalendarDays className="w-4 h-4 text-[#C6FF3E]" /> Classes
          </button>
          <button
            type="button"
            onClick={onOpenProfile}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.09] text-xs font-bold transition"
          >
            <User className="w-4 h-4 text-[#C6FF3E]" /> Profile
          </button>
        </div>
      </div>

      {/* Status notice for Pending / Rejected */}
      {health === 'pending' && (
        <div className="rounded-2xl border border-amber-400/30 bg-amber-400/10 px-5 py-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-amber-200">Membership Pending Approval</p>
            <p className="text-xs text-amber-200/80 mt-0.5">
              Your account is registered. The front desk will approve your account, assign a membership plan, and pair you with a coach shortly.
            </p>
          </div>
        </div>
      )}
      {health === 'rejected' && (
        <div className="rounded-2xl border border-red-400/30 bg-red-400/10 px-5 py-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-300 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-red-200">Membership Request Declined</p>
            <p className="text-xs text-red-200/80 mt-0.5">
              Please reach out to the gym front desk to reactivate or discuss your membership.
            </p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="bg-[#141416] border border-white/[0.07] rounded-3xl p-12 flex flex-col items-center justify-center gap-3 text-zinc-500">
          <Loader2 className="w-6 h-6 animate-spin text-[#C6FF3E]" />
          <p className="text-xs font-semibold">Loading your dashboard...</p>
        </div>
      ) : (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Membership</span>
                <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${style.badge}`}>
                  {style.label}
                </span>
              </div>
              <p className="font-display text-3xl mt-2 tracking-wide">
                {health === 'pending'
                  ? 'PENDING'
                  : health === 'rejected'
                    ? 'REJECTED'
                    : (profile.plan || 'NO PLAN').toUpperCase()}
              </p>
              <p className={`text-xs font-semibold mt-1 ${style.text}`}>
                {health === 'pending'
                  ? 'Awaiting front desk approval'
                  : health === 'rejected'
                    ? 'Contact front desk'
                    : daysLeft === null
                      ? 'Ask front desk to activate'
                      : daysLeft < 0
                        ? `Expired ${Math.abs(daysLeft)} days ago`
                        : daysLeft === 0
                          ? 'Expires today'
                          : `${daysLeft} days left`}
              </p>
            </TiltCard>

            <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Expiry Date</span>
                <CalendarCheck className="w-4 h-4 text-[#C6FF3E]" />
              </div>
              <p className="font-display text-2xl mt-3 tracking-wide">
                {formatShortDate(profile.planExpiryDate)}
              </p>
              <p className="text-xs text-zinc-500 mt-1">
                {todayAttendance?.checkInTime
                  ? `Today: In ${todayAttendance.checkInTime}${
                      todayAttendance.checkOutTime ? ` · Out ${todayAttendance.checkOutTime}` : ''
                    }`
                  : `Started: ${formatShortDate(profile.planStartDate)}`}
              </p>
            </TiltCard>

            <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Assigned Coach</span>
                <UserCheck className="w-4 h-4 text-[#C6FF3E]" />
              </div>
              <p className="font-display text-2xl mt-3 tracking-wide truncate">
                {coachName ? coachName.toUpperCase() : 'UNASSIGNED'}
              </p>
              <p className="text-xs text-zinc-500 mt-1 truncate">
                {assignedCoach?.specialization ||
                  (coachName ? 'Personal guidance active' : 'Coach not assigned yet')}
              </p>
            </TiltCard>

            <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Total Paid</span>
                <IndianRupee className="w-4 h-4 text-[#C6FF3E]" />
              </div>
              <p className="font-display text-3xl mt-2 tracking-wide">
                ₹{totalPaid.toLocaleString('en-IN')}
              </p>
              <p className={`text-xs font-semibold mt-1 ${pendingDue > 0 ? 'text-orange-400' : 'text-zinc-500'}`}>
                {pendingDue > 0
                  ? `Pending due: ₹${pendingDue.toLocaleString('en-IN')}`
                  : `${sortedPayments.length} ${sortedPayments.length === 1 ? 'payment' : 'payments'}`}
              </p>
            </TiltCard>
          </div>

          {/* Workout & Diet */}
          <ScrollReveal>
            <div className="bg-[#141416] border border-white/[0.07] rounded-3xl p-6">
              <div>
                <h2 className="font-display text-2xl tracking-wide flex items-center gap-2">
                  <Dumbbell className="w-5 h-5 text-[#C6FF3E]" /> WORKOUT &amp; DIET PLAN
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  {coachName ? `Assigned by Coach ${coachName}` : 'Coach plan updates appear here automatically.'}
                </p>
              </div>

              {!hasWorkoutOrDiet ? (
                <div className="mt-5 rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] p-8 text-center">
                  <p className="text-sm font-bold">Your coach has not assigned a plan yet.</p>
                </div>
              ) : (
                <div className="mt-5 grid md:grid-cols-2 gap-4">
                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-5">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[#C6FF3E] flex items-center gap-2">
                      <Dumbbell className="w-4 h-4" /> Workout Plan
                    </p>
                    <p className="text-sm text-zinc-200 mt-3 whitespace-pre-wrap leading-relaxed">
                      {clientPlan?.workout || 'No workout instructions added yet.'}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-5">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-sky-300 flex items-center gap-2">
                      <UtensilsCrossed className="w-4 h-4" /> Diet Plan
                    </p>
                    <p className="text-sm text-zinc-200 mt-3 whitespace-pre-wrap leading-relaxed">
                      {clientPlan?.diet || 'No diet instructions added yet.'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </ScrollReveal>

          {/* Attendance & Payments */}
          <div className="grid lg:grid-cols-2 gap-5">
            <ScrollReveal>
              <div className="bg-[#141416] border border-white/[0.07] rounded-3xl p-6 h-full">
                <div className="flex items-center gap-2">
                  <CalendarCheck className="w-5 h-5 text-[#C6FF3E]" />
                  <h2 className="font-display text-2xl tracking-wide">THIS MONTH ATTENDANCE</h2>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-2xl border border-emerald-400/25 bg-emerald-400/15 p-4">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">Present Days</p>
                    <p className="font-display text-3xl text-emerald-300 mt-1">{presentDays}</p>
                  </div>
                  <div className="rounded-2xl border border-red-400/25 bg-red-400/15 p-4">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-red-300">Absent Days</p>
                    <p className="font-display text-3xl text-red-300 mt-1">{absentDays}</p>
                  </div>
                </div>

                {monthAttendance.length === 0 ? (
                  <div className="mt-4 rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] p-6 text-center">
                    <p className="text-xs font-bold">No attendance recorded this month</p>
                    <p className="text-[11px] text-zinc-500 mt-1">
                      Tap &quot;Check In Now&quot; when you arrive at the gym.
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 space-y-2 max-h-64 overflow-y-auto pr-1">
                    {monthAttendance.map(rec => (
                      <div
                        key={rec.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.03] px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <p className="font-semibold">{formatShortDate(rec.date)}</p>
                          {rec.checkInTime && (
                            <p className="text-[10px] text-zinc-500 flex items-center gap-1 mt-0.5">
                              <Clock className="w-3 h-3" /> In {rec.checkInTime}
                              {rec.checkOutTime ? ` · Out ${rec.checkOutTime}` : ''}
                            </p>
                          )}
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${
                            rec.status === 'Present'
                              ? 'bg-emerald-400/15 text-emerald-300 border-emerald-400/25'
                              : 'bg-red-400/15 text-red-300 border-red-400/25'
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

            <ScrollReveal delay={0.05}>
              <div className="bg-[#141416] border border-white/[0.07] rounded-3xl p-6 h-full">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-[#C6FF3E]" />
                  <h2 className="font-display text-2xl tracking-wide">PAYMENT HISTORY</h2>
                </div>
                <p className="text-xs text-zinc-500 mt-0.5">Only payments linked to your account are shown.</p>

                {sortedPayments.length === 0 ? (
                  <div className="mt-5 rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] p-6 text-center">
                    <p className="text-xs font-bold">No payments recorded yet</p>
                    <p className="text-[11px] text-zinc-500 mt-1">
                      Payments recorded at the front desk will appear here automatically.
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 space-y-2.5 max-h-80 overflow-y-auto pr-1">
                    {sortedPayments.map(p => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.03] px-4 py-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-bold truncate">{p.plan}</p>
                          <p className="text-[11px] text-zinc-500 mt-0.5">
                            {formatShortDate(p.date)} · {p.method}
                          </p>
                        </div>
                        <p className="font-display text-xl text-[#C6FF3E] shrink-0">
                          ₹{p.amount.toLocaleString('en-IN')}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </ScrollReveal>
          </div>

          {/* Available Plans */}
          <ScrollReveal delay={0.08}>
            <div className="bg-[#141416] border border-white/[0.07] rounded-3xl p-6">
              <div className="flex items-center gap-2">
                <Layers className="w-5 h-5 text-[#C6FF3E]" />
                <h2 className="font-display text-2xl tracking-wide">AVAILABLE PLANS</h2>
              </div>
              <p className="text-xs text-zinc-500 mt-0.5">
                Live membership options configured in the gym database.
              </p>

              {plans.length === 0 ? (
                <div className="mt-4 rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] p-6 text-center">
                  <p className="text-xs font-bold">No plans published yet</p>
                </div>
              ) : (
                <div className="mt-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {plans.map(plan => {
                    const isCurrent =
                      (profile.planId && profile.planId === plan.id) ||
                      (profile.plan && profile.plan.toLowerCase() === plan.name.toLowerCase());
                    return (
                      <div
                        key={plan.id}
                        className={`rounded-2xl border p-5 flex flex-col justify-between gap-3 ${
                          isCurrent
                            ? 'border-[#C6FF3E]/50 bg-[#C6FF3E]/[0.07]'
                            : 'border-white/[0.07] bg-white/[0.03]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-500">
                              {plan.durationMonths} {plan.durationMonths === 1 ? 'Month' : 'Months'}
                            </span>
                            {isCurrent && (
                              <span className="px-2 py-0.5 rounded-full bg-[#C6FF3E] text-black text-[10px] font-extrabold">
                                Current
                              </span>
                            )}
                          </div>
                          <h3 className="font-display text-2xl tracking-wide mt-2">
                            {plan.name.toUpperCase()}
                          </h3>
                          {plan.description && (
                            <p className="text-xs text-zinc-500 mt-1.5">{plan.description}</p>
                          )}
                        </div>
                        <p className="font-display text-3xl text-[#C6FF3E]">
                          ₹{plan.price.toLocaleString('en-IN')}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </ScrollReveal>
        </>
      )}
    </div>
  );
}
