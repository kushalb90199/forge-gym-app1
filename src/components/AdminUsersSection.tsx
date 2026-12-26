import { useMemo, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  Loader2,
  Mail,
  Phone,
  Search,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
  UserX,
  X,
} from 'lucide-react';
import {
  db,
  getAvatarInitials,
  isSafeAvatarUrl,
  OWNER_EMAIL,
  ROLE_META,
} from '../firebase';
import type { UserProfile, UserRole, UserStatus } from '../firebase';
import { ScrollReveal, TiltCard } from './MotionFX';

interface AdminUsersSectionProps {
  currentUser: UserProfile;
  users: UserProfile[];
  loading: boolean;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}

const ROLE_FILTERS: Array<'all' | UserRole> = ['all', 'owner', 'admin', 'manager', 'coach', 'client'];

export function AdminUsersSection({
  currentUser,
  users,
  loading,
  showToast,
}: AdminUsersSectionProps) {
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [search, setSearch] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);

  const isOwnerViewer = currentUser.role === 'owner';

  const counts = useMemo(() => {
    const active = users.filter(u => (u.status || 'active') === 'active').length;
    const inactive = users.length - active;
    const staff = users.filter(
      u => u.role === 'admin' || u.role === 'manager' || u.role === 'coach',
    ).length;
    return { total: users.length, active, inactive, staff };
  }, [users]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter(u => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return [u.displayName, u.name, u.email, u.phone, u.role]
        .filter(Boolean)
        .some(v => String(v).toLowerCase().includes(q));
    });
  }, [users, roleFilter, search]);

  const canModifyTarget = (target: UserProfile): boolean => {
    const isOwnerTarget =
      target.role === 'owner' || target.email.toLowerCase() === OWNER_EMAIL.toLowerCase();
    if (isOwnerTarget) return false;
    if (target.uid === currentUser.uid) return false;
    if (!isOwnerViewer && target.role === 'admin') return false;
    return true;
  };

  const toggleStatus = async (target: UserProfile) => {
    if (!canModifyTarget(target)) {
      showToast('You do not have permission to modify this account.', 'error');
      return;
    }

    const nextStatus: UserStatus = (target.status || 'active') === 'active' ? 'inactive' : 'active';
    setBusyUid(target.uid);
    try {
      await updateDoc(doc(db, 'users', target.uid), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      showToast(
        `${target.name || target.displayName} is now ${nextStatus === 'active' ? 'active' : 'deactivated'}.`,
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update user status.', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const handleDelete = async (target: UserProfile) => {
    if (!canModifyTarget(target)) {
      showToast('You do not have permission to delete this account.', 'error');
      return;
    }
    setBusyUid(target.uid);
    try {
      await deleteDoc(doc(db, 'users', target.uid));
      setConfirmDeleteUid(null);
      showToast(`Deleted ${target.name || target.displayName}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete user.', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-bold tracking-[0.22em] text-zinc-500 uppercase">Admin Controls</p>
        <h1 className="font-display text-4xl sm:text-5xl tracking-wide leading-none mt-1">
          ALL <span className="text-[#C6FF3E]">USERS</span>
        </h1>
        <p className="text-sm text-zinc-500 mt-2">
          {isOwnerViewer
            ? 'View all registered accounts and activate, deactivate, or delete any account except the Owner.'
            : 'Admins can manage Managers, Coaches, and Clients. Owner and fellow Admin accounts are protected.'}
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Total Users</p>
          <p className="font-display text-4xl mt-2">{counts.total}</p>
        </TiltCard>
        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Active</p>
          <p className="font-display text-4xl mt-2 text-emerald-400">{counts.active}</p>
        </TiltCard>
        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Deactivated</p>
          <p className="font-display text-4xl mt-2 text-red-400">{counts.inactive}</p>
        </TiltCard>
        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Staff Accounts</p>
          <p className="font-display text-4xl mt-2 text-[#C6FF3E]">{counts.staff}</p>
        </TiltCard>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {ROLE_FILTERS.map(r => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={`px-3.5 py-2 rounded-xl border text-xs font-bold capitalize transition ${
                roleFilter === r
                  ? 'bg-[#C6FF3E] text-black border-[#C6FF3E]'
                  : 'border-white/[0.08] bg-[#141416] text-zinc-400 hover:bg-white/[0.06]'
              }`}
            >
              {r === 'all' ? 'All Roles' : ROLE_META[r].label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#141416] px-3.5 py-2.5 w-full sm:w-72">
          <Search className="w-4 h-4 text-zinc-500 shrink-0" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search name, email, phone..."
            className="bg-transparent text-xs w-full placeholder:text-zinc-600"
          />
          {search && (
            <button type="button" onClick={() => setSearch('')} className="text-zinc-500 hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* List */}
      <ScrollReveal>
        <div className="bg-[#141416] border border-white/[0.07] rounded-3xl overflow-hidden">
          {loading ? (
            <div className="p-12 flex flex-col items-center justify-center gap-3 text-zinc-500">
              <Loader2 className="w-6 h-6 animate-spin text-[#C6FF3E]" />
              <p className="text-xs font-semibold">Loading user accounts...</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-12 text-center">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-white/[0.05] grid place-items-center text-zinc-500">
                <Users className="w-6 h-6" />
              </div>
              <p className="font-bold text-sm mt-3">No matching users</p>
              <p className="text-xs text-zinc-500 mt-1">Adjust your search or role filter.</p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {filtered.map(u => {
                const isActive = (u.status || 'active') === 'active';
                const modifiable = canModifyTarget(u);
                const isBusy = busyUid === u.uid;
                const meta = ROLE_META[u.role];

                return (
                  <div
                    key={u.uid}
                    className="p-4 sm:px-6 flex flex-wrap items-center gap-4 hover:bg-white/[0.025] transition"
                  >
                    {isSafeAvatarUrl(u.photoDataUrl) ? (
                      <img
                        src={u.photoDataUrl}
                        alt={u.displayName}
                        className="w-11 h-11 rounded-full object-cover border border-white/[0.1] shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-[#C6FF3E] text-black font-extrabold text-xs grid place-items-center shrink-0">
                        {getAvatarInitials(u.name || u.displayName)}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-sm truncate">{u.name || u.displayName}</p>
                        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${meta.badgeClass}`}>
                          {meta.label}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                            isActive
                              ? 'bg-emerald-400/15 text-emerald-300 border-emerald-400/25'
                              : 'bg-red-400/15 text-red-300 border-red-400/25'
                          }`}
                        >
                          {isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500 mt-1">
                        <span className="inline-flex items-center gap-1.5 truncate">
                          <Mail className="w-3 h-3 shrink-0" /> {u.email}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Phone className="w-3 h-3 shrink-0" /> {u.phone || 'No phone'}
                        </span>
                      </div>
                    </div>

                    {!modifiable ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#C6FF3E]/25 bg-[#C6FF3E]/10 text-[#C6FF3E] text-[11px] font-bold">
                        <ShieldAlert className="w-3.5 h-3.5" /> Protected
                      </span>
                    ) : confirmDeleteUid === u.uid ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteUid(null)}
                          className="px-2.5 py-1.5 rounded-xl border border-white/[0.1] text-xs font-bold"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDelete(u)}
                          className="px-3 py-1.5 rounded-xl bg-red-500 text-white text-xs font-bold flex items-center gap-1"
                        >
                          {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          Delete
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void toggleStatus(u)}
                          className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition disabled:opacity-50 ${
                            isActive
                              ? 'border-red-400/30 bg-red-400/10 text-red-300 hover:bg-red-400/20'
                              : 'border-emerald-400/30 bg-emerald-400/15 text-emerald-300 hover:bg-emerald-400/25'
                          }`}
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : isActive ? (
                            <UserX className="w-3.5 h-3.5" />
                          ) : (
                            <UserCheck className="w-3.5 h-3.5" />
                          )}
                          {isActive ? 'Deactivate' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteUid(u.uid)}
                          aria-label={`Delete ${u.displayName}`}
                          className="p-2 rounded-xl border border-red-400/25 bg-red-400/10 text-red-300 hover:bg-red-400/20 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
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
