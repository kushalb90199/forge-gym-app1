import { useMemo, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
} from 'firebase/auth';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Camera,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  Phone,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import {
  auth,
  clipStr,
  compressAvatarToDataUrl,
  db,
  getAvatarInitials,
  getSecondaryAuth,
  isSafeAvatarUrl,
  isValidEmail,
  OWNER_EMAIL,
  ROLE_META,
} from '../firebase';
import type { UserProfile, UserStatus } from '../firebase';
import { ScrollReveal, TiltCard } from './MotionFX';

interface StaffSectionProps {
  currentUser: UserProfile;
  users: UserProfile[];
  loading: boolean;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}

type StaffTab = 'coach' | 'manager' | 'admin';

export function StaffSection({
  currentUser,
  users,
  loading,
  showToast,
}: StaffSectionProps) {
  const isOwner = currentUser.role === 'owner';
  const isAdmin = currentUser.role === 'admin';
  const canManage = isOwner || isAdmin;

  const [tab, setTab] = useState<StaffTab>('coach');
  const [query, setQuery] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [createRole, setCreateRole] = useState<StaffTab>('coach');
  const [editing, setEditing] = useState<UserProfile | null>(null);

  // Create form state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [bio, setBio] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [formError, setFormError] = useState('');
  const createPhotoRef = useRef<HTMLInputElement>(null);
  const editPhotoRef = useRef<HTMLInputElement>(null);

  // Edit form state
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editSpec, setEditSpec] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editPhoto, setEditPhoto] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');

  // Row actions
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [resettingUid, setResettingUid] = useState<string | null>(null);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);

  const coaches = useMemo(() => users.filter(u => u.role === 'coach'), [users]);
  const managers = useMemo(() => users.filter(u => u.role === 'manager'), [users]);
  const admins = useMemo(() => users.filter(u => u.role === 'admin'), [users]);

  const activeList = tab === 'coach' ? coaches : tab === 'manager' ? managers : admins;
  const filteredList = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return activeList;
    return activeList.filter(u =>
      [u.displayName, u.name, u.email, u.phone, u.specialization]
        .filter(Boolean)
        .some(v => String(v).toLowerCase().includes(q)),
    );
  }, [activeList, query]);

  const openCreateModal = (role: StaffTab) => {
    if (role === 'admin' && !isOwner) {
      showToast('Only the Owner can create Admin accounts.', 'error');
      return;
    }
    setCreateRole(role);
    setFullName('');
    setEmail('');
    setPhone('');
    setPassword('');
    setSpecialization('');
    setBio('');
    setPhotoDataUrl('');
    setFormError('');
    setShowPass(false);
    setCreateOpen(true);
  };

  const openEditModal = (staff: UserProfile) => {
    setEditing(staff);
    setEditName(staff.name || staff.displayName);
    setEditPhone(staff.phone || '');
    setEditSpec(staff.specialization || '');
    setEditBio(staff.bio || '');
    setEditPhoto(staff.photoDataUrl || '');
    setEditError('');
  };

  const handlePhotoPick = async (
    e: ChangeEvent<HTMLInputElement>,
    target: 'create' | 'edit',
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const compressed = await compressAvatarToDataUrl(file);
      if (target === 'create') setPhotoDataUrl(compressed);
      else setEditPhoto(compressed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not process image.';
      if (target === 'create') setFormError(msg);
      else setEditError(msg);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleCreateStaff = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (createRole === 'admin' && !isOwner) {
      setFormError('Only the Owner can create Admin accounts.');
      return;
    }

    const cleanName = clipStr(fullName, 80);
    const cleanEmail = clipStr(email.toLowerCase(), 120);
    const cleanPhone = clipStr(phone, 30);
    const cleanSpec = clipStr(specialization, 100);
    const cleanBio = clipStr(bio, 500);

    if (cleanName.length < 2) {
      setFormError('Please enter the full name (at least 2 characters).');
      return;
    }
    if (!isValidEmail(cleanEmail)) {
      setFormError('Please enter a valid email address.');
      return;
    }
    if (users.some(u => u.email.toLowerCase() === cleanEmail)) {
      setFormError('An account with this email already exists in the system.');
      return;
    }
    if (cleanPhone.length > 0 && cleanPhone.replace(/\D/g, '').length < 7) {
      setFormError('Please enter a valid phone number.');
      return;
    }
    if (password.length < 6) {
      setFormError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    const secondaryAuth = getSecondaryAuth();
    try {
      const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, password);
      const newUid = cred.user.uid;
      try {
        await signOut(secondaryAuth);
      } catch {
        // Best-effort secondary cleanup.
      }

      const payload: Record<string, unknown> = {
        uid: newUid,
        displayName: cleanName,
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        role: createRole,
        status: 'active',
        specialization: cleanSpec,
        bio: cleanBio,
        photoDataUrl: photoDataUrl || '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (createRole === 'coach') {
        payload.trainerName = cleanName;
      }

      await setDoc(doc(db, 'users', newUid), payload);
      setTab(createRole);
      setCreateOpen(false);
      showToast(
        `${ROLE_META[createRole].label} "${cleanName}" created. They can log in immediately with ${cleanEmail}.`,
        'success',
      );
    } catch (err) {
      try {
        await signOut(secondaryAuth);
      } catch {
        // Ignore cleanup failure.
      }
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/email-already-in-use') {
        setFormError(
          'This email is already registered in Firebase Auth. Use another email or delete the old Auth user in Firebase Console.',
        );
      } else if (code === 'auth/invalid-email') {
        setFormError('Please enter a valid email address.');
      } else if (code === 'auth/weak-password') {
        setFormError('Password must be at least 6 characters.');
      } else if (code === 'auth/operation-not-allowed') {
        setFormError('Email/Password sign-in is disabled in Firebase Console.');
      } else {
        setFormError(err instanceof Error ? err.message : 'Could not create staff account.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setEditError('');

    const cleanName = clipStr(editName, 80);
    const cleanPhone = clipStr(editPhone, 30);
    const cleanSpec = clipStr(editSpec, 100);
    const cleanBio = clipStr(editBio, 500);

    if (cleanName.length < 2) {
      setEditError('Full name must be at least 2 characters.');
      return;
    }

    setEditSaving(true);
    try {
      const patch: Record<string, unknown> = {
        displayName: cleanName,
        name: cleanName,
        phone: cleanPhone,
        specialization: cleanSpec,
        bio: cleanBio,
        photoDataUrl: editPhoto || '',
        updatedAt: serverTimestamp(),
      };
      if (editing.role === 'coach') {
        patch.trainerName = cleanName;
      }
      await updateDoc(doc(db, 'users', editing.uid), patch);
      setEditing(null);
      showToast(`Updated ${cleanName}.`, 'success');
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Could not update staff member.');
    } finally {
      setEditSaving(false);
    }
  };

  const toggleStatus = async (member: UserProfile) => {
    if (member.email.toLowerCase() === OWNER_EMAIL.toLowerCase() || member.role === 'owner') {
      showToast('The Owner account cannot be deactivated.', 'error');
      return;
    }
    if (member.uid === currentUser.uid) {
      showToast('You cannot deactivate your own active session.', 'error');
      return;
    }
    if (isAdmin && member.role === 'admin') {
      showToast('Only the Owner can deactivate an Admin.', 'error');
      return;
    }

    const nextStatus: UserStatus = (member.status || 'active') === 'active' ? 'inactive' : 'active';
    setBusyUid(member.uid);
    try {
      await updateDoc(doc(db, 'users', member.uid), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      showToast(
        `${member.name || member.displayName} is now ${nextStatus === 'active' ? 'active' : 'deactivated'}.`,
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update staff status.', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const handleResetPassword = async (member: UserProfile) => {
    setResettingUid(member.uid);
    try {
      await sendPasswordResetEmail(auth, member.email);
      showToast(`Password reset email sent to ${member.email}.`, 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not send password reset email.',
        'error',
      );
    } finally {
      setResettingUid(null);
    }
  };

  const handleDeleteStaff = async (member: UserProfile) => {
    if (member.role === 'owner' || member.email.toLowerCase() === OWNER_EMAIL.toLowerCase()) {
      showToast('The Owner account cannot be deleted.', 'error');
      return;
    }
    if (member.uid === currentUser.uid) {
      showToast('You cannot delete your own account.', 'error');
      return;
    }
    if (isAdmin && member.role === 'admin') {
      showToast('Only the Owner can delete an Admin account.', 'error');
      return;
    }

    setBusyUid(member.uid);
    try {
      await deleteDoc(doc(db, 'users', member.uid));
      setConfirmDeleteUid(null);
      showToast(
        `${member.name || member.displayName} removed from staff directory.`,
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete staff member.', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const allowedCreateRoles: StaffTab[] = isOwner
    ? ['coach', 'manager', 'admin']
    : isAdmin
      ? ['coach', 'manager']
      : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold tracking-[0.22em] text-zinc-500 uppercase">
            Team &amp; Staff
          </p>
          <h1 className="font-display text-4xl sm:text-5xl tracking-wide leading-none mt-1">
            STAFF <span className="text-[#C6FF3E]">MANAGEMENT</span>
          </h1>
          <p className="text-sm text-zinc-500 mt-2">
            {isOwner
              ? 'Create Admins, Managers, and Coaches. Upload photos, edit bios, reset passwords, or remove accounts.'
              : isAdmin
                ? 'Manage Managers and Coaches. Only the Owner can create or delete Admins.'
                : 'View active staff members.'}
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openCreateModal('coach')}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C6FF3E] text-black text-xs font-extrabold hover:bg-[#D4FF6B] transition"
            >
              <UserPlus className="w-4 h-4" /> Add Coach
            </button>
            <button
              type="button"
              onClick={() => openCreateModal('manager')}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/[0.12] bg-white/[0.05] hover:bg-white/[0.1] text-xs font-extrabold transition"
            >
              <ShieldCheck className="w-4 h-4 text-[#C6FF3E]" /> Add Manager
            </button>
            {isOwner && (
              <button
                type="button"
                onClick={() => openCreateModal('admin')}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-amber-400/35 bg-amber-400/10 hover:bg-amber-400/20 text-amber-300 text-xs font-extrabold transition"
              >
                <Shield className="w-4 h-4" /> Add Admin
              </button>
            )}
          </div>
        )}
      </div>

      {/* Real KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Coaches</p>
          <p className="font-display text-4xl mt-2">{coaches.length}</p>
          <p className="text-xs text-emerald-400 font-semibold mt-1">
            {coaches.filter(c => (c.status || 'active') === 'active').length} active
          </p>
        </TiltCard>
        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Managers</p>
          <p className="font-display text-4xl mt-2">{managers.length}</p>
          <p className="text-xs text-sky-300 font-semibold mt-1">
            {managers.filter(m => (m.status || 'active') === 'active').length} active
          </p>
        </TiltCard>
        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Admins</p>
          <p className="font-display text-4xl mt-2 text-amber-300">{admins.length}</p>
          <p className="text-xs text-zinc-500 mt-1">
            {admins.filter(a => (a.status || 'active') === 'active').length} active
          </p>
        </TiltCard>
        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Total Staff</p>
          <p className="font-display text-4xl mt-2 text-[#C6FF3E]">
            {coaches.length + managers.length + admins.length}
          </p>
          <p className="text-xs text-zinc-500 mt-1">Real accounts only</p>
        </TiltCard>
      </div>

      {/* Tabs & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-2xl border border-white/[0.08] bg-[#141416] p-1 gap-1">
          {(
            [
              ['coach', `Coaches (${coaches.length})`, Users],
              ['manager', `Managers (${managers.length})`, ShieldCheck],
              ['admin', `Admins (${admins.length})`, Shield],
            ] as Array<[StaffTab, string, typeof Users]>
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 ${
                tab === id
                  ? 'bg-[#C6FF3E] text-black'
                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#141416] px-3.5 py-2.5 w-full sm:w-72">
          <Search className="w-4 h-4 text-zinc-500 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={`Search ${tab}s...`}
            className="bg-transparent text-xs w-full placeholder:text-zinc-600"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-zinc-500 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Directory List */}
      <ScrollReveal>
        <div className="bg-[#141416] border border-white/[0.07] rounded-3xl overflow-hidden">
          {loading ? (
            <div className="p-12 flex flex-col items-center justify-center gap-3 text-zinc-500">
              <Loader2 className="w-6 h-6 animate-spin text-[#C6FF3E]" />
              <p className="text-xs font-semibold">Loading staff directory...</p>
            </div>
          ) : filteredList.length === 0 ? (
            <div className="p-12 text-center">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-white/[0.05] grid place-items-center text-zinc-500">
                <Users className="w-6 h-6" />
              </div>
              <p className="font-bold text-sm mt-3">No {tab}s found</p>
              <p className="text-xs text-zinc-500 mt-1">
                {query
                  ? 'Try clearing your search filter.'
                  : canManage && (tab !== 'admin' || isOwner)
                    ? `Click "Add ${ROLE_META[tab].label}" to create the first real account.`
                    : 'No accounts exist in this role yet.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {filteredList.map(staff => {
                const isActive = (staff.status || 'active') === 'active';
                const isBusy = busyUid === staff.uid;
                const isResetting = resettingUid === staff.uid;
                const roleMeta = ROLE_META[staff.role];
                const canModifyRow =
                  canManage &&
                  staff.uid !== currentUser.uid &&
                  staff.role !== 'owner' &&
                  (!isAdmin || staff.role !== 'admin');
                const canEditRow =
                  canManage && (staff.uid === currentUser.uid || !isAdmin || staff.role !== 'admin');

                return (
                  <div
                    key={staff.uid}
                    className="p-4 sm:px-6 flex flex-col lg:flex-row lg:items-center gap-4 hover:bg-white/[0.025] transition"
                  >
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      {isSafeAvatarUrl(staff.photoDataUrl) ? (
                        <img
                          src={staff.photoDataUrl}
                          alt={staff.name || staff.displayName}
                          className="w-12 h-12 rounded-2xl object-cover border border-white/[0.1] shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-2xl bg-[#C6FF3E] text-black font-extrabold text-sm grid place-items-center shrink-0">
                          {getAvatarInitials(staff.name || staff.displayName)}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-bold text-sm truncate">
                            {staff.name || staff.displayName}
                          </p>
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${roleMeta.badgeClass}`}
                          >
                            {roleMeta.label}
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

                        {staff.specialization && (
                          <p className="text-xs font-semibold text-[#C6FF3E] mt-0.5">
                            {staff.specialization}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500 mt-1">
                          <span className="inline-flex items-center gap-1.5 truncate">
                            <Mail className="w-3 h-3 shrink-0" /> {staff.email}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <Phone className="w-3 h-3 shrink-0" /> {staff.phone || 'No phone'}
                          </span>
                        </div>

                        {staff.bio && (
                          <p className="text-[11px] text-zinc-400 mt-1.5 line-clamp-2 max-w-xl">
                            {staff.bio}
                          </p>
                        )}
                      </div>
                    </div>

                    {canManage && (
                      <div className="flex flex-wrap items-center gap-2">
                        {canEditRow && (
                          <button
                            type="button"
                            onClick={() => openEditModal(staff)}
                            className="px-3 py-2 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] text-xs font-bold flex items-center gap-1.5"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-[#C6FF3E]" /> Edit
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={isResetting}
                          onClick={() => handleResetPassword(staff)}
                          className="px-3 py-2 rounded-xl border border-sky-400/25 bg-sky-400/10 text-sky-300 hover:bg-sky-400/20 text-xs font-bold flex items-center gap-1.5 disabled:opacity-60"
                        >
                          {isResetting ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <KeyRound className="w-3.5 h-3.5" />
                          )}
                          Reset Password
                        </button>

                        {canModifyRow ? (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => toggleStatus(staff)}
                              className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition disabled:opacity-50 ${
                                isActive
                                  ? 'border-orange-400/30 bg-orange-400/10 text-orange-300 hover:bg-orange-400/20'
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

                            {confirmDeleteUid === staff.uid ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteUid(null)}
                                  className="px-2.5 py-2 rounded-xl border border-white/[0.1] text-xs font-bold"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleDeleteStaff(staff)}
                                  className="px-3 py-2 rounded-xl bg-red-500 text-white text-xs font-bold flex items-center gap-1"
                                >
                                  {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                  Confirm
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUid(staff.uid)}
                                aria-label={`Delete ${staff.displayName}`}
                                className="px-2.5 py-2 rounded-xl border border-red-400/25 bg-red-400/10 text-red-300 hover:bg-red-400/20 text-xs font-bold flex items-center gap-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        ) : (
                          isAdmin &&
                          staff.role === 'admin' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-white/[0.1] text-[10px] font-bold text-zinc-400">
                              <ShieldAlert className="w-3 h-3" /> Owner Only
                            </span>
                          )
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </ScrollReveal>

      {/* Create Staff Modal */}
      {createOpen && (
        <div className="forge-modal-backdrop fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#161618] border border-white/[0.1] rounded-3xl w-full max-w-lg p-6 relative max-h-[92vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              aria-label="Close modal"
              className="w-9 h-9 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] grid place-items-center absolute top-4 right-4"
            >
              <X className="w-4 h-4" />
            </button>

            <p className="text-[11px] font-bold tracking-[0.2em] text-[#C6FF3E] uppercase">
              Create Staff Account
            </p>
            <h2 className="font-display text-3xl tracking-wide mt-1">
              ADD {ROLE_META[createRole].label.toUpperCase()}
            </h2>
            <p className="text-xs text-zinc-500 mt-1">
              Creates a real Firebase login without signing you out.
            </p>

            <form onSubmit={handleCreateStaff} className="mt-5 space-y-3.5">
              {/* Role selector */}
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Role
                </label>
                <div className={`mt-1.5 grid gap-2 ${allowedCreateRoles.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
                  {allowedCreateRoles.map(r => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setCreateRole(r)}
                      className={`py-2.5 rounded-xl border text-xs font-extrabold transition ${
                        createRole === r
                          ? 'bg-[#C6FF3E] text-black border-[#C6FF3E]'
                          : 'border-white/[0.1] bg-white/[0.03] text-zinc-400 hover:bg-white/[0.07]'
                      }`}
                    >
                      {ROLE_META[r].label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Photo picker */}
              <div className="flex items-center gap-4 pt-1">
                {photoDataUrl ? (
                  <img
                    src={photoDataUrl}
                    alt="Preview"
                    className="w-16 h-16 rounded-2xl object-cover border border-[#C6FF3E]"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-white/[0.05] border border-dashed border-white/[0.2] grid place-items-center text-zinc-500">
                    <Camera className="w-6 h-6" />
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={() => createPhotoRef.current?.click()}
                    className="px-3.5 py-2 rounded-xl border border-white/[0.12] bg-white/[0.05] hover:bg-white/[0.1] text-xs font-bold flex items-center gap-1.5"
                  >
                    {uploadingPhoto ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Camera className="w-3.5 h-3.5 text-[#C6FF3E]" />
                    )}
                    {photoDataUrl ? 'Change Photo' : 'Upload Photo'}
                  </button>
                  {photoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setPhotoDataUrl('')}
                      className="px-2.5 py-2 rounded-xl border border-red-400/25 bg-red-400/10 text-red-300 text-xs font-bold"
                    >
                      Remove
                    </button>
                  )}
                  <input
                    ref={createPhotoRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={e => handlePhotoPick(e, 'create')}
                    className="hidden"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={fullName}
                    onChange={e => setFullName(e.target.value)}
                    placeholder="e.g. Ravi Kumar"
                    className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm focus:border-[#C6FF3E]/60"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Phone
                  </label>
                  <input
                    type="tel"
                    maxLength={30}
                    value={phone}
                    onChange={e => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm focus:border-[#C6FF3E]/60"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Email *
                </label>
                <input
                  type="email"
                  required
                  maxLength={120}
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="staff@yourgym.com"
                  className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm focus:border-[#C6FF3E]/60"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Password *
                </label>
                <div className="relative mt-1">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 pr-10 text-sm focus:border-[#C6FF3E]/60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(s => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Specialization
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={specialization}
                  onChange={e => setSpecialization(e.target.value)}
                  placeholder="e.g. Strength & Fat Loss"
                  className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm focus:border-[#C6FF3E]/60"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Bio
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={bio}
                  onChange={e => setBio(e.target.value)}
                  placeholder="Short experience summary..."
                  className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm resize-none focus:border-[#C6FF3E]/60"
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
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-white/[0.1] text-xs font-bold hover:bg-white/[0.06]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl bg-[#C6FF3E] text-black text-xs font-extrabold hover:bg-[#D4FF6B] disabled:opacity-60 flex items-center gap-2"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  Create {ROLE_META[createRole].label}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Staff Modal */}
      {editing && (
        <div className="forge-modal-backdrop fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#161618] border border-white/[0.1] rounded-3xl w-full max-w-md p-6 relative max-h-[92vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setEditing(null)}
              aria-label="Close modal"
              className="w-9 h-9 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] grid place-items-center absolute top-4 right-4"
            >
              <X className="w-4 h-4" />
            </button>

            <p className="text-[11px] font-bold tracking-[0.2em] text-[#C6FF3E] uppercase">
              Edit {ROLE_META[editing.role].label}
            </p>
            <h2 className="font-display text-3xl tracking-wide mt-1">
              {(editing.name || editing.displayName).toUpperCase()}
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">{editing.email}</p>

            <form onSubmit={handleSaveEdit} className="mt-5 space-y-3.5">
              <div className="flex items-center gap-4">
                {isSafeAvatarUrl(editPhoto) ? (
                  <img
                    src={editPhoto}
                    alt="Staff avatar"
                    className="w-16 h-16 rounded-2xl object-cover border border-[#C6FF3E]"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-[#C6FF3E] text-black font-extrabold text-lg grid place-items-center">
                    {getAvatarInitials(editName || editing.displayName)}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={() => editPhotoRef.current?.click()}
                    className="px-3.5 py-2 rounded-xl border border-white/[0.12] bg-white/[0.05] hover:bg-white/[0.1] text-xs font-bold flex items-center gap-1.5"
                  >
                    {uploadingPhoto ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Camera className="w-3.5 h-3.5 text-[#C6FF3E]" />
                    )}
                    {editPhoto ? 'Change Photo' : 'Upload Photo'}
                  </button>
                  {editPhoto && (
                    <button
                      type="button"
                      onClick={() => setEditPhoto('')}
                      className="px-2.5 py-2 rounded-xl border border-red-400/25 bg-red-400/10 text-red-300 text-xs font-bold"
                    >
                      Remove
                    </button>
                  )}
                  <input
                    ref={editPhotoRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={e => handlePhotoPick(e, 'edit')}
                    className="hidden"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={editName}
                  onChange={e => setEditName(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm focus:border-[#C6FF3E]/60"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Phone
                </label>
                <input
                  type="tel"
                  maxLength={30}
                  value={editPhone}
                  onChange={e => setEditPhone(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm focus:border-[#C6FF3E]/60"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Specialization
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={editSpec}
                  onChange={e => setEditSpec(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm focus:border-[#C6FF3E]/60"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Bio
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={editBio}
                  onChange={e => setEditBio(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm resize-none focus:border-[#C6FF3E]/60"
                />
              </div>

              {editError && (
                <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-3.5 py-2.5 text-xs font-semibold text-red-300">
                  {editError}
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2.5 rounded-xl border border-white/[0.1] text-xs font-bold hover:bg-white/[0.06]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="px-5 py-2.5 rounded-xl bg-[#C6FF3E] text-black text-xs font-extrabold hover:bg-[#D4FF6B] disabled:opacity-60 flex items-center gap-2"
                >
                  {editSaving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
