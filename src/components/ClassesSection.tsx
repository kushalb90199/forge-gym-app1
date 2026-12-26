import { useMemo, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Edit3,
  Loader2,
  MapPin,
  Plus,
  Search,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { CLASS_TYPES, DAYS_OF_WEEK, getTodayDayShort } from '../data';
import {
  clipStr,
  createAppNotification,
  db,
  formatTime12,
  makeRecordId,
} from '../firebase';
import type { ClassBooking, GymClassRecord, UserProfile } from '../firebase';
import { ScrollReveal, TiltCard } from './MotionFX';

interface ClassesSectionProps {
  currentUser: UserProfile;
  classes: GymClassRecord[];
  bookings: ClassBooking[];
  coaches: UserProfile[];
  loading: boolean;
  initialCoachFilter?: string | null;
  onClearCoachFilter?: () => void;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}

const DAY_OPTIONS = ['Daily', ...DAYS_OF_WEEK] as const;

export function ClassesSection({
  currentUser,
  classes,
  bookings,
  coaches,
  loading,
  initialCoachFilter,
  onClearCoachFilter,
  showToast,
}: ClassesSectionProps) {
  const canManage = ['owner', 'admin', 'manager'].includes(currentUser.role);
  const isCoach = currentUser.role === 'coach';
  const isClient = currentUser.role === 'client';

  const [tab, setTab] = useState<'all' | 'bookings'>('all');
  const [dayFilter, setDayFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [busyClassId, setBusyClassId] = useState<string | null>(null);

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GymClassRecord | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<string>(CLASS_TYPES[0]);
  const [coachId, setCoachId] = useState('');
  const [day, setDay] = useState<string>('Daily');
  const [startTime, setStartTime] = useState('07:00');
  const [endTime, setEndTime] = useState('08:00');
  const [capacity, setCapacity] = useState('20');
  const [room, setRoom] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const todayShort = getTodayDayShort();

  const myBookingByClassId = useMemo(() => {
    const map = new Map<string, ClassBooking>();
    for (const b of bookings) {
      if (b.clientId === currentUser.uid) {
        map.set(b.classId, b);
      }
    }
    return map;
  }, [bookings, currentUser.uid]);

  const roleScopedClasses = useMemo(() => {
    if (isCoach) {
      return classes.filter(c => c.coachId === currentUser.uid);
    }
    return classes;
  }, [classes, isCoach, currentUser.uid]);

  const filteredClasses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...roleScopedClasses]
      .filter(c => {
        if (initialCoachFilter && c.coachId !== initialCoachFilter) return false;
        if (dayFilter === 'today') {
          if (c.day !== 'Daily' && c.day !== todayShort) return false;
        } else if (dayFilter !== 'all' && c.day !== dayFilter) {
          return false;
        }
        if (typeFilter !== 'all' && c.type !== typeFilter) return false;
        if (!q) return true;
        return [c.name, c.type, c.coachName, c.day, c.room, c.description]
          .filter(Boolean)
          .some(v => String(v).toLowerCase().includes(q));
      })
      .sort((a, b) => a.startTime.localeCompare(b.startTime) || a.name.localeCompare(b.name));
  }, [roleScopedClasses, initialCoachFilter, dayFilter, todayShort, typeFilter, search]);

  const myBookingsSorted = useMemo(
    () =>
      [...bookings]
        .filter(b => b.clientId === currentUser.uid)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [bookings, currentUser.uid],
  );

  const filteredCoachName = useMemo(() => {
    if (!initialCoachFilter) return '';
    const match = coaches.find(c => c.uid === initialCoachFilter);
    return match ? match.name || match.displayName : 'Selected Coach';
  }, [initialCoachFilter, coaches]);

  const kpis = useMemo(() => {
    const totalBooked = roleScopedClasses.reduce((s, c) => s + (c.bookedCount || 0), 0);
    const totalCap = roleScopedClasses.reduce((s, c) => s + (c.capacity || 0), 0);
    const todayCount = roleScopedClasses.filter(c => c.day === 'Daily' || c.day === todayShort).length;
    return {
      totalClasses: roleScopedClasses.length,
      todayCount,
      totalBooked,
      totalCap,
    };
  }, [roleScopedClasses, todayShort]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setType(CLASS_TYPES[0]);
    setCoachId(coaches[0]?.uid || '');
    setDay('Daily');
    setStartTime('07:00');
    setEndTime('08:00');
    setCapacity('20');
    setRoom('');
    setDescription('');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (cls: GymClassRecord) => {
    setEditing(cls);
    setName(cls.name);
    setType(cls.type);
    setCoachId(cls.coachId);
    setDay(cls.day);
    setStartTime(cls.startTime);
    setEndTime(cls.endTime);
    setCapacity(String(cls.capacity));
    setRoom(cls.room || '');
    setDescription(cls.description || '');
    setFormError('');
    setModalOpen(true);
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanName = clipStr(name, 80);
    const cleanRoom = clipStr(room, 80);
    const cleanDesc = clipStr(description, 300);
    const cleanCap = Math.round(Number(capacity));
    const selectedCoach = coaches.find(c => c.uid === coachId) || null;

    if (cleanName.length < 2) {
      setFormError('Class name must be at least 2 characters.');
      return;
    }
    if (!startTime || !endTime) {
      setFormError('Please select start and end times.');
      return;
    }
    if (endTime <= startTime) {
      setFormError('End time must be after start time.');
      return;
    }
    if (!Number.isFinite(cleanCap) || cleanCap < 1 || cleanCap > 500) {
      setFormError('Capacity must be between 1 and 500.');
      return;
    }
    if (editing && cleanCap < (editing.bookedCount || 0)) {
      setFormError(`Capacity cannot be lower than current bookings (${editing.bookedCount}).`);
      return;
    }

    setSaving(true);
    try {
      const coachName = selectedCoach ? clipStr(selectedCoach.name || selectedCoach.displayName, 80) : '';
      if (editing) {
        await updateDoc(doc(db, 'classes', editing.id), {
          name: cleanName,
          type,
          coachId: selectedCoach ? selectedCoach.uid : '',
          coachName,
          day,
          startTime,
          endTime,
          capacity: cleanCap,
          bookedCount: editing.bookedCount || 0,
          room: cleanRoom,
          description: cleanDesc,
          updatedAt: serverTimestamp(),
        });
        showToast(`Updated class "${cleanName}".`, 'success');
      } else {
        const id = makeRecordId('CLS');
        await setDoc(doc(db, 'classes', id), {
          id,
          name: cleanName,
          type,
          coachId: selectedCoach ? selectedCoach.uid : '',
          coachName,
          day,
          startTime,
          endTime,
          capacity: cleanCap,
          bookedCount: 0,
          room: cleanRoom,
          description: cleanDesc,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (selectedCoach) {
          void createAppNotification({
            type: 'system',
            title: 'New Class Assigned',
            body: `You are assigned to coach ${cleanName} (${day}, ${formatTime12(startTime)}).`,
            targetRoles: ['coach'],
            targetUid: selectedCoach.uid,
          });
        }
        showToast(`Created class "${cleanName}".`, 'success');
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save class.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClass = async (cls: GymClassRecord) => {
    setDeletingId(cls.id);
    try {
      const bSnap = await getDocs(query(collection(db, 'bookings'), where('classId', '==', cls.id)));
      const batch = writeBatch(db);
      bSnap.forEach(bDoc => {
        batch.delete(bDoc.ref);
      });
      batch.delete(doc(db, 'classes', cls.id));
      await batch.commit();
      setConfirmDeleteId(null);
      showToast(`Deleted class "${cls.name}".`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete class.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const handleToggleBooking = async (cls: GymClassRecord) => {
    if (!isClient) return;
    const bookingId = `${cls.id}_${currentUser.uid}`;
    const existingBooking = myBookingByClassId.get(cls.id);
    setBusyClassId(cls.id);

    try {
      const action = await runTransaction(db, async tx => {
        const clsRef = doc(db, 'classes', cls.id);
        const bookingRef = doc(db, 'bookings', bookingId);
        const [clsSnap, bookingSnap] = await Promise.all([tx.get(clsRef), tx.get(bookingRef)]);

        if (!clsSnap.exists()) {
          throw new Error('This class is no longer available.');
        }

        const clsData = clsSnap.data() as GymClassRecord;
        const currentBooked = Math.max(0, clsData.bookedCount || 0);

        if (bookingSnap.exists() || existingBooking) {
          tx.delete(bookingRef);
          tx.update(clsRef, {
            bookedCount: Math.max(0, currentBooked - 1),
            updatedAt: serverTimestamp(),
          });
          return 'cancelled' as const;
        }

        if (currentBooked >= clsData.capacity) {
          throw new Error('Sorry, this class is already full.');
        }

        tx.set(bookingRef, {
          id: bookingId,
          classId: cls.id,
          className: clipStr(clsData.name, 80),
          clientId: currentUser.uid,
          clientName: clipStr(currentUser.name || currentUser.displayName, 80),
          coachId: clsData.coachId || '',
          day: clsData.day,
          startTime: clsData.startTime,
          endTime: clsData.endTime,
          status: 'booked',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tx.update(clsRef, {
          bookedCount: currentBooked + 1,
          updatedAt: serverTimestamp(),
        });
        return 'booked' as const;
      });

      if (action === 'booked') {
        showToast(`Booked your spot in ${cls.name}.`, 'success');
        void createAppNotification({
          type: 'booking',
          title: 'New Class Booking',
          body: `${currentUser.name || currentUser.displayName} booked ${cls.name} (${cls.day}, ${formatTime12(cls.startTime)}).`,
          targetRoles: ['owner', 'admin', 'manager'],
        });
      } else {
        showToast(`Cancelled your booking for ${cls.name}.`, 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update booking.', 'error');
    } finally {
      setBusyClassId(null);
    }
  };

  const handleCancelByBooking = async (booking: ClassBooking) => {
    const matched = classes.find(c => c.id === booking.classId);
    if (matched) {
      await handleToggleBooking(matched);
      return;
    }
    setBusyClassId(booking.classId);
    try {
      await runTransaction(db, async tx => {
        const clsRef = doc(db, 'classes', booking.classId);
        const bookingRef = doc(db, 'bookings', booking.id);
        const clsSnap = await tx.get(clsRef);
        tx.delete(bookingRef);
        if (clsSnap.exists()) {
          const d = clsSnap.data() as GymClassRecord;
          tx.update(clsRef, {
            bookedCount: Math.max(0, (d.bookedCount || 0) - 1),
            updatedAt: serverTimestamp(),
          });
        }
      });
      showToast(`Cancelled your booking for ${booking.className}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not cancel booking.', 'error');
    } finally {
      setBusyClassId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold tracking-[0.22em] text-zinc-500 uppercase">
            {isCoach ? 'Coach Schedule' : 'Unified Schedule'}
          </p>
          <h1 className="font-display text-4xl sm:text-5xl tracking-wide leading-none mt-1">
            {isCoach ? 'MY ' : ''}
            <span className="text-[#C6FF3E]">CLASSES</span>
          </h1>
          <p className="text-sm text-zinc-500 mt-2">
            {canManage
              ? 'Create, edit, or delete live gym classes. Bookings update in real time from client reservations.'
              : isCoach
                ? 'Showing only classes assigned to you.'
                : 'Browse live classes, reserve your spot, or manage your bookings.'}
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C6FF3E] text-black text-xs font-extrabold hover:bg-[#D4FF6B] transition"
          >
            <Plus className="w-4 h-4" /> Add Class
          </button>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-wider">
            {isCoach ? 'My Classes' : 'Total Classes'}
          </p>
          <p className="font-display text-4xl mt-2">{kpis.totalClasses}</p>
        </TiltCard>
        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-wider">
            Today ({todayShort})
          </p>
          <p className="font-display text-4xl mt-2 text-[#C6FF3E]">{kpis.todayCount}</p>
        </TiltCard>
        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-wider">
            {isClient ? 'My Bookings' : 'Spots Booked'}
          </p>
          <p className="font-display text-4xl mt-2 text-emerald-400">
            {isClient ? myBookingsSorted.length : kpis.totalBooked}
          </p>
        </TiltCard>
        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Total Capacity</p>
          <p className="font-display text-4xl mt-2">{kpis.totalCap}</p>
        </TiltCard>
      </div>

      {/* Client Tabs */}
      {isClient && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('all')}
            className={`px-4 py-2 rounded-xl border text-xs font-extrabold transition ${
              tab === 'all'
                ? 'bg-[#C6FF3E] text-black border-[#C6FF3E]'
                : 'border-white/[0.08] bg-[#141416] text-zinc-400 hover:bg-white/[0.06]'
            }`}
          >
            All Classes ({roleScopedClasses.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('bookings')}
            className={`px-4 py-2 rounded-xl border text-xs font-extrabold transition ${
              tab === 'bookings'
                ? 'bg-[#C6FF3E] text-black border-[#C6FF3E]'
                : 'border-white/[0.08] bg-[#141416] text-zinc-400 hover:bg-white/[0.06]'
            }`}
          >
            My Bookings ({myBookingsSorted.length})
          </button>
        </div>
      )}

      {tab === 'bookings' && isClient ? (
        <ScrollReveal>
          <div className="bg-[#141416] border border-white/[0.07] rounded-3xl overflow-hidden">
            {myBookingsSorted.length === 0 ? (
              <div className="p-12 text-center">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-white/[0.05] grid place-items-center text-zinc-500">
                  <CalendarDays className="w-6 h-6" />
                </div>
                <p className="font-bold text-sm mt-3">No bookings yet</p>
                <p className="text-xs text-zinc-500 mt-1">
                  Switch to All Classes and tap Book Spot on any available session.
                </p>
                <button
                  type="button"
                  onClick={() => setTab('all')}
                  className="mt-4 px-4 py-2 rounded-xl bg-[#C6FF3E] text-black text-xs font-extrabold hover:bg-[#D4FF6B]"
                >
                  Browse Classes
                </button>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {myBookingsSorted.map(b => {
                  const busy = busyClassId === b.classId;
                  return (
                    <div
                      key={b.id}
                      className="p-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 hover:bg-white/[0.025] transition"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-full border border-emerald-400/25 bg-emerald-400/15 text-emerald-300 text-[10px] font-bold">
                            Booked
                          </span>
                          <p className="font-bold text-sm truncate">{b.className}</p>
                        </div>
                        <p className="text-xs text-zinc-500 mt-1 flex flex-wrap items-center gap-3">
                          <span className="inline-flex items-center gap-1">
                            <CalendarDays className="w-3.5 h-3.5" /> {b.day}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" /> {formatTime12(b.startTime)} – {formatTime12(b.endTime)}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleCancelByBooking(b)}
                        className="px-3.5 py-2 rounded-xl border border-red-400/30 bg-red-400/10 text-red-300 hover:bg-red-400/20 text-xs font-bold flex items-center gap-1.5 disabled:opacity-60"
                      >
                        {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        Cancel Spot
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </ScrollReveal>
      ) : (
        <>
          {/* Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {initialCoachFilter && (
                <button
                  type="button"
                  onClick={() => onClearCoachFilter?.()}
                  className="px-3 py-2 rounded-xl border border-[#C6FF3E]/40 bg-[#C6FF3E]/12 text-[#C6FF3E] text-xs font-bold flex items-center gap-1.5"
                >
                  Coach: {filteredCoachName} <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setDayFilter('all')}
                className={`px-3 py-2 rounded-xl border text-xs font-bold transition ${
                  dayFilter === 'all'
                    ? 'bg-[#C6FF3E] text-black border-[#C6FF3E]'
                    : 'border-white/[0.08] bg-[#141416] text-zinc-400 hover:bg-white/[0.06]'
                }`}
              >
                All Days
              </button>
              <button
                type="button"
                onClick={() => setDayFilter('today')}
                className={`px-3 py-2 rounded-xl border text-xs font-bold transition ${
                  dayFilter === 'today'
                    ? 'bg-[#C6FF3E] text-black border-[#C6FF3E]'
                    : 'border-white/[0.08] bg-[#141416] text-zinc-400 hover:bg-white/[0.06]'
                }`}
              >
                Today ({todayShort})
              </button>
              <select
                value={typeFilter}
                onChange={e => setTypeFilter(e.target.value)}
                aria-label="Filter by class type"
                className="px-3 py-2 rounded-xl border border-white/[0.08] bg-[#141416] text-xs font-bold text-zinc-300"
              >
                <option value="all">All Types</option>
                {CLASS_TYPES.map(t => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#141416] px-3.5 py-2.5 w-full sm:w-72">
              <Search className="w-4 h-4 text-zinc-500 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search class, coach, room..."
                className="bg-transparent text-xs w-full placeholder:text-zinc-600"
              />
              {search && (
                <button type="button" onClick={() => setSearch('')} className="text-zinc-500 hover:text-white">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Class Grid */}
          {loading ? (
            <div className="bg-[#141416] border border-white/[0.07] rounded-3xl p-12 flex flex-col items-center justify-center gap-3 text-zinc-500">
              <Loader2 className="w-6 h-6 animate-spin text-[#C6FF3E]" />
              <p className="text-xs font-semibold">Loading live classes...</p>
            </div>
          ) : filteredClasses.length === 0 ? (
            <div className="bg-[#141416] border border-dashed border-white/[0.12] rounded-3xl p-12 text-center">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-white/[0.05] grid place-items-center text-zinc-500">
                <CalendarDays className="w-6 h-6" />
              </div>
              <p className="font-bold text-sm mt-3">No classes found</p>
              <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
                {canManage
                  ? 'Click "Add Class" to publish your first real class schedule.'
                  : isCoach
                    ? 'When the Owner, Admin, or Manager assigns a class to you, it will appear here.'
                    : 'No classes match your current filter yet.'}
              </p>
            </div>
          ) : (
            <ScrollReveal>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredClasses.map(cls => {
                  const booked = Math.max(0, cls.bookedCount || 0);
                  const pct = cls.capacity > 0 ? Math.min(100, Math.round((booked / cls.capacity) * 100)) : 0;
                  const isFull = booked >= cls.capacity;
                  const isBookedByMe = myBookingByClassId.has(cls.id);
                  const busy = busyClassId === cls.id;

                  return (
                    <TiltCard
                      key={cls.id}
                      className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5 flex flex-col justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2.5 py-1 rounded-full border border-[#C6FF3E]/25 bg-[#C6FF3E]/12 text-[#C6FF3E] text-[10px] font-extrabold uppercase tracking-wider">
                              {cls.type}
                            </span>
                            <span className="px-2.5 py-1 rounded-full border border-white/[0.1] bg-white/[0.05] text-zinc-300 text-[10px] font-bold">
                              {cls.day}
                            </span>
                          </div>

                          {canManage && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEdit(cls)}
                                aria-label={`Edit ${cls.name}`}
                                className="w-8 h-8 rounded-lg border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] grid place-items-center"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(cls.id)}
                                aria-label={`Delete ${cls.name}`}
                                className="w-8 h-8 rounded-lg border border-red-400/25 bg-red-400/10 text-red-300 hover:bg-red-400/20 grid place-items-center"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        <h2 className="font-display text-2xl tracking-wide mt-3 leading-tight">
                          {cls.name.toUpperCase()}
                        </h2>
                        {cls.description && (
                          <p className="text-xs text-zinc-500 mt-1.5 line-clamp-2">{cls.description}</p>
                        )}

                        <div className="mt-4 space-y-1.5 text-xs text-zinc-300">
                          <p className="flex items-center gap-2">
                            <Clock className="w-3.5 h-3.5 text-[#C6FF3E] shrink-0" />
                            <span>
                              {formatTime12(cls.startTime)} – {formatTime12(cls.endTime)}
                            </span>
                          </p>
                          <p className="flex items-center gap-2">
                            <UserCheck className="w-3.5 h-3.5 text-[#C6FF3E] shrink-0" />
                            <span className="truncate">{cls.coachName || 'Coach TBD'}</span>
                          </p>
                          {cls.room && (
                            <p className="flex items-center gap-2 text-zinc-400">
                              <MapPin className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{cls.room}</span>
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="space-y-3 pt-2 border-t border-white/[0.06]">
                        <div>
                          <div className="flex items-center justify-between text-[11px] font-bold">
                            <span className="inline-flex items-center gap-1 text-zinc-400">
                              <Users className="w-3.5 h-3.5" />
                              {booked} / {cls.capacity} booked
                            </span>
                            <span className={isFull ? 'text-red-400' : 'text-emerald-400'}>
                              {isFull ? 'Full' : `${cls.capacity - booked} left`}
                            </span>
                          </div>
                          <div className="mt-1.5 h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                isFull ? 'bg-red-400' : 'bg-[#C6FF3E]'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>

                        {isClient && (
                          <button
                            type="button"
                            disabled={busy || (isFull && !isBookedByMe)}
                            onClick={() => void handleToggleBooking(cls)}
                            className={`w-full py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition disabled:opacity-50 ${
                              isBookedByMe
                                ? 'border border-emerald-400/35 bg-emerald-400/15 text-emerald-300 hover:bg-red-400/15 hover:text-red-300 hover:border-red-400/35'
                                : isFull
                                  ? 'border border-white/[0.08] bg-white/[0.04] text-zinc-500 cursor-not-allowed'
                                  : 'bg-[#C6FF3E] text-black hover:bg-[#D4FF6B]'
                            }`}
                          >
                            {busy ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : isBookedByMe ? (
                              <>
                                <CheckCircle2 className="w-4 h-4" /> Booked (Tap to Cancel)
                              </>
                            ) : isFull ? (
                              'Class Full'
                            ) : (
                              'Book Spot'
                            )}
                          </button>
                        )}

                        {canManage && confirmDeleteId === cls.id && (
                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.08]">
                            <span className="text-[11px] font-bold text-red-300">Delete class?</span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2.5 py-1 rounded-lg border border-white/[0.1] text-[11px] font-bold"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={deletingId === cls.id}
                                onClick={() => void handleDeleteClass(cls)}
                                className="px-2.5 py-1 rounded-lg bg-red-500 text-white text-[11px] font-bold flex items-center gap-1"
                              >
                                {deletingId === cls.id && <Loader2 className="w-3 h-3 animate-spin" />}
                                Delete
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </TiltCard>
                  );
                })}
              </div>
            </ScrollReveal>
          )}
        </>
      )}

      {/* Add / Edit Class Modal */}
      {modalOpen && (
        <div className="forge-modal-backdrop fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#161618] border border-white/[0.1] rounded-3xl w-full max-w-lg p-6 relative max-h-[90vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              aria-label="Close modal"
              className="w-9 h-9 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] grid place-items-center absolute top-4 right-4"
            >
              <X className="w-4 h-4" />
            </button>

            <p className="text-[11px] font-bold tracking-[0.2em] text-[#C6FF3E] uppercase">
              {editing ? 'Edit Class' : 'New Class'}
            </p>
            <h2 className="font-display text-3xl tracking-wide mt-1">
              {editing ? editing.name.toUpperCase() : 'ADD CLASS'}
            </h2>

            <form onSubmit={e => void handleSaveClass(e)} className="mt-5 space-y-3.5">
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Class Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="e.g. Morning Strength"
                  className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm focus:border-[#C6FF3E]/60"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Type *
                  </label>
                  <select
                    value={type}
                    onChange={e => setType(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3 py-2.5 text-sm"
                  >
                    {CLASS_TYPES.map(t => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Day *
                  </label>
                  <select
                    value={day}
                    onChange={e => setDay(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3 py-2.5 text-sm"
                  >
                    {DAY_OPTIONS.map(d => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Start Time *
                  </label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={e => setStartTime(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    End Time *
                  </label>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={e => setEndTime(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Coach
                  </label>
                  <select
                    value={coachId}
                    onChange={e => setCoachId(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3 py-2.5 text-sm"
                  >
                    <option value="">-- Unassigned --</option>
                    {coaches.map(c => (
                      <option key={c.uid} value={c.uid}>
                        {c.name || c.displayName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Capacity *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={500}
                    value={capacity}
                    onChange={e => setCapacity(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Room / Studio
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={room}
                  onChange={e => setRoom(e.target.value)}
                  placeholder="e.g. Main Floor / Studio A"
                  className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Description
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder="Short class overview..."
                  className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm resize-none"
                />
              </div>

              {formError && (
                <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-3.5 py-2.5 text-xs font-semibold text-red-300">
                  {formError}
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-white/[0.1] text-xs font-bold hover:bg-white/[0.06]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-[#C6FF3E] text-black text-xs font-extrabold hover:bg-[#D4FF6B] disabled:opacity-60 flex items-center gap-2"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  {editing ? 'Save Changes' : 'Create Class'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
