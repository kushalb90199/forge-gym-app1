import { useMemo, useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { CalendarCheck, Check, Clock, Loader2, LogIn, LogOut, Search, Users, X } from 'lucide-react';
import {
  clipStr,
  db,
  getAvatarInitials,
  getNowTimeLabel,
  getTodayHeaderLabel,
  getTodayStr,
  isSafeAvatarUrl,
} from '../firebase';
import type { AttendanceRecord, AttendanceStatus, UserProfile } from '../firebase';
import { ScrollReveal, TiltCard } from './MotionFX';

interface AttendanceSectionProps {
  currentUser: UserProfile;
  clients: UserProfile[];
  attendance: AttendanceRecord[];
  loading: boolean;
  subtitle?: string;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}

export function AttendanceSection({
  currentUser,
  clients,
  attendance,
  loading,
  subtitle,
  showToast,
}: AttendanceSectionProps) {
  const todayStr = getTodayStr();
  const [search, setSearch] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const todayMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const rec of attendance) {
      if (rec.date === todayStr) {
        map.set(rec.clientId, rec);
      }
    }
    return map;
  }, [attendance, todayStr]);

  const counts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let inGym = 0;
    for (const c of clients) {
      const rec = todayMap.get(c.uid);
      if (rec?.status === 'Present') present += 1;
      else if (rec?.status === 'Absent') absent += 1;
      if (rec?.currentlyIn) inGym += 1;
    }
    return {
      total: clients.length,
      present,
      absent,
      inGym,
      unmarked: Math.max(0, clients.length - present - absent),
    };
  }, [clients, todayMap]);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(c =>
      [c.displayName, c.name, c.phone, c.email, c.plan]
        .filter(Boolean)
        .some(v => String(v).toLowerCase().includes(q)),
    );
  }, [clients, search]);

  const markStatus = async (client: UserProfile, status: AttendanceStatus) => {
    const docId = `${client.uid}_${todayStr}`;
    const existing = todayMap.get(client.uid);
    const assignedCoachId =
      client.assignedCoachId || (currentUser.role === 'coach' ? currentUser.uid : '');
    const nowLabel = getNowTimeLabel();

    setBusyKey(`${client.uid}_${status}`);
    try {
      if (existing) {
        await updateDoc(doc(db, 'attendance', docId), {
          status,
          checkInTime: status === 'Present' ? existing.checkInTime || nowLabel : '',
          checkOutTime: status === 'Absent' ? '' : existing.checkOutTime || '',
          currentlyIn: status === 'Present' ? Boolean(existing.currentlyIn) : false,
          markedBy: currentUser.uid,
          markedByName: clipStr(currentUser.name || currentUser.displayName, 80),
          assignedCoachId,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'attendance', docId), {
          id: docId,
          clientId: client.uid,
          clientName: clipStr(client.name || client.displayName, 80),
          date: todayStr,
          status,
          checkInTime: status === 'Present' ? nowLabel : '',
          checkOutTime: '',
          currentlyIn: status === 'Present',
          markedBy: currentUser.uid,
          markedByName: clipStr(currentUser.name || currentUser.displayName, 80),
          assignedCoachId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      showToast(`Marked ${client.name || client.displayName} as ${status} for today.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save attendance.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const toggleCheckInOut = async (client: UserProfile) => {
    const docId = `${client.uid}_${todayStr}`;
    const existing = todayMap.get(client.uid);
    const isCurrentlyIn = Boolean(existing?.currentlyIn);
    const assignedCoachId =
      client.assignedCoachId || (currentUser.role === 'coach' ? currentUser.uid : '');
    const nowLabel = getNowTimeLabel();

    setBusyKey(`${client.uid}_toggle`);
    try {
      if (existing) {
        if (isCurrentlyIn) {
          await updateDoc(doc(db, 'attendance', docId), {
            status: 'Present',
            checkOutTime: nowLabel,
            currentlyIn: false,
            markedBy: currentUser.uid,
            markedByName: clipStr(currentUser.name || currentUser.displayName, 80),
            assignedCoachId,
            updatedAt: serverTimestamp(),
          });
          showToast(
            `${client.name || client.displayName} checked out at ${nowLabel}.`,
            'success',
          );
        } else {
          await updateDoc(doc(db, 'attendance', docId), {
            status: 'Present',
            checkInTime: nowLabel,
            checkOutTime: '',
            currentlyIn: true,
            markedBy: currentUser.uid,
            markedByName: clipStr(currentUser.name || currentUser.displayName, 80),
            assignedCoachId,
            updatedAt: serverTimestamp(),
          });
          showToast(
            `${client.name || client.displayName} checked in at ${nowLabel}.`,
            'success',
          );
        }
      } else {
        await setDoc(doc(db, 'attendance', docId), {
          id: docId,
          clientId: client.uid,
          clientName: clipStr(client.name || client.displayName, 80),
          date: todayStr,
          status: 'Present',
          checkInTime: nowLabel,
          checkOutTime: '',
          currentlyIn: true,
          markedBy: currentUser.uid,
          markedByName: clipStr(currentUser.name || currentUser.displayName, 80),
          assignedCoachId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast(`${client.name || client.displayName} checked in at ${nowLabel}.`, 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update check-in.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-bold tracking-[0.22em] text-zinc-500 uppercase">
          Daily Check-In · {getTodayHeaderLabel()}
        </p>
        <h1 className="font-display text-4xl sm:text-5xl tracking-wide leading-none mt-1">
          TODAY&apos;S <span className="text-[#C6FF3E]">ATTENDANCE</span>
        </h1>
        <p className="text-sm text-zinc-500 mt-2">
          {subtitle || 'Check clients in/out with live timestamps or mark Present/Absent for today.'}
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Total Listed</p>
          <p className="font-display text-4xl mt-2">{counts.total}</p>
        </TiltCard>
        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-wider">In Gym Now</p>
          <p className="font-display text-4xl mt-2 text-[#C6FF3E]">{counts.inGym}</p>
        </TiltCard>
        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Present Today</p>
          <p className="font-display text-4xl mt-2 text-emerald-400">{counts.present}</p>
        </TiltCard>
        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Absent Today</p>
          <p className="font-display text-4xl mt-2 text-red-400">{counts.absent}</p>
        </TiltCard>
        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Unmarked</p>
          <p className="font-display text-4xl mt-2 text-orange-400">{counts.unmarked}</p>
        </TiltCard>
      </div>

      {/* Search */}
      <div className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#141416] px-3.5 py-2.5 w-full sm:w-80">
        <Search className="w-4 h-4 text-zinc-500 shrink-0" />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search client name or phone..."
          className="bg-transparent text-xs w-full placeholder:text-zinc-600"
        />
        {search && (
          <button type="button" onClick={() => setSearch('')} className="text-zinc-500 hover:text-white">
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* List */}
      <ScrollReveal>
        <div className="bg-[#141416] border border-white/[0.07] rounded-3xl overflow-hidden">
          {loading ? (
            <div className="p-12 flex flex-col items-center justify-center gap-3 text-zinc-500">
              <Loader2 className="w-6 h-6 animate-spin text-[#C6FF3E]" />
              <p className="text-xs font-semibold">Loading attendance roster...</p>
            </div>
          ) : filteredClients.length === 0 ? (
            <div className="p-12 text-center">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-white/[0.05] grid place-items-center text-zinc-500">
                <Users className="w-6 h-6" />
              </div>
              <p className="font-bold text-sm mt-3">No clients to mark</p>
              <p className="text-xs text-zinc-500 mt-1">
                {currentUser.role === 'coach'
                  ? 'Once the Owner, Admin, or Manager assigns clients to you, they will appear here.'
                  : 'Registered clients will show up here for daily check-in.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {filteredClients.map(client => {
                const rec = todayMap.get(client.uid);
                const status = rec?.status;
                const isCurrentlyIn = Boolean(rec?.currentlyIn);
                const presentBusy = busyKey === `${client.uid}_Present`;
                const absentBusy = busyKey === `${client.uid}_Absent`;
                const toggleBusy = busyKey === `${client.uid}_toggle`;
                const anyBusy = presentBusy || absentBusy || toggleBusy;

                return (
                  <div
                    key={client.uid}
                    className="p-4 sm:px-6 flex flex-wrap items-center gap-4 hover:bg-white/[0.025] transition"
                  >
                    {isSafeAvatarUrl(client.photoDataUrl) ? (
                      <img
                        src={client.photoDataUrl}
                        alt={client.displayName}
                        className="w-11 h-11 rounded-full object-cover border border-white/[0.1] shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-[#C6FF3E] text-black font-extrabold text-xs grid place-items-center shrink-0">
                        {getAvatarInitials(client.name || client.displayName)}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-sm truncate">{client.name || client.displayName}</p>
                        {isCurrentlyIn && (
                          <span className="px-2 py-0.5 rounded-full bg-[#C6FF3E]/15 border border-[#C6FF3E]/30 text-[#C6FF3E] text-[10px] font-bold">
                            In Gym
                          </span>
                        )}
                        {status === 'Present' && !isCurrentlyIn && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-400/15 border border-emerald-400/25 text-emerald-300 text-[10px] font-bold inline-flex items-center gap-1">
                            <Check className="w-3 h-3" /> Present
                          </span>
                        )}
                        {status === 'Absent' && (
                          <span className="px-2 py-0.5 rounded-full bg-red-400/15 border border-red-400/25 text-red-300 text-[10px] font-bold inline-flex items-center gap-1">
                            <X className="w-3 h-3" /> Absent
                          </span>
                        )}
                        {!status && (
                          <span className="px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.1] text-zinc-400 text-[10px] font-bold">
                            Not marked
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-500 mt-0.5 flex flex-wrap items-center gap-x-2">
                        <span>{client.plan || (client.approvalStatus === 'pending' ? 'Pending Approval' : 'No plan')}</span>
                        {client.phone && <span>· {client.phone}</span>}
                        {rec?.checkInTime && (
                          <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                            · <Clock className="w-3 h-3" /> In {rec.checkInTime}
                            {rec.checkOutTime ? ` / Out ${rec.checkOutTime}` : ''}
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={anyBusy}
                        onClick={() => void toggleCheckInOut(client)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition disabled:opacity-60 ${
                          isCurrentlyIn
                            ? 'bg-orange-400 text-black hover:bg-orange-300'
                            : 'bg-[#C6FF3E] text-black hover:bg-[#D4FF6B]'
                        }`}
                      >
                        {toggleBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : isCurrentlyIn ? (
                          <LogOut className="w-3.5 h-3.5" />
                        ) : (
                          <LogIn className="w-3.5 h-3.5" />
                        )}
                        {isCurrentlyIn ? 'Check Out' : 'Check In'}
                      </button>

                      <button
                        type="button"
                        disabled={anyBusy}
                        onClick={() => void markStatus(client, 'Present')}
                        className={`px-3 py-2 rounded-xl border text-xs font-extrabold flex items-center gap-1 transition disabled:opacity-60 ${
                          status === 'Present'
                            ? 'bg-emerald-500 border-emerald-500 text-white'
                            : 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300 hover:bg-emerald-400/20'
                        }`}
                      >
                        {presentBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CalendarCheck className="w-3.5 h-3.5" />
                        )}
                        Present
                      </button>
                      <button
                        type="button"
                        disabled={anyBusy}
                        onClick={() => void markStatus(client, 'Absent')}
                        className={`px-3 py-2 rounded-xl border text-xs font-extrabold flex items-center gap-1 transition disabled:opacity-60 ${
                          status === 'Absent'
                            ? 'bg-red-500 border-red-500 text-white'
                            : 'border-red-400/30 bg-red-400/10 text-red-300 hover:bg-red-400/20'
                        }`}
                      >
                        {absentBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <X className="w-3.5 h-3.5" />
                        )}
                        Absent
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </ScrollReveal>
    </div>
  );
}
