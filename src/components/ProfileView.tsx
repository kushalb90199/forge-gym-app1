import { useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  Camera,
  Loader2,
  LogOut,
  Mail,
  Phone,
  ShieldCheck,
  Trash2,
  User,
} from 'lucide-react';
import {
  clipStr,
  compressAvatarToDataUrl,
  db,
  formatBytesApprox,
  getAvatarInitials,
  handleFirestoreError,
  isSafeAvatarUrl,
  OperationType,
  ROLE_META,
} from '../firebase';
import type { UserProfile } from '../firebase';
import { ScrollReveal, TiltCard } from './MotionFX';

interface ProfileViewProps {
  profile: UserProfile;
  onProfileUpdated: (next: UserProfile) => void;
  onLogout: () => void;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}

export function ProfileView({
  profile,
  onProfileUpdated,
  onLogout,
  showToast,
}: ProfileViewProps) {
  const [displayName, setDisplayName] = useState(profile.name || profile.displayName);
  const [phone, setPhone] = useState(profile.phone || '');
  const [specialization, setSpecialization] = useState(profile.specialization || '');
  const [bio, setBio] = useState(profile.bio || '');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const roleInfo = ROLE_META[profile.role];
  const avatarUrl = isSafeAvatarUrl(profile.photoDataUrl) ? profile.photoDataUrl : null;
  const isStaff = profile.role !== 'client';

  const handlePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError(null);
    setUploading(true);
    try {
      const compressed = await compressAvatarToDataUrl(file);
      const path = `users/${profile.uid}`;
      try {
        await updateDoc(doc(db, 'users', profile.uid), {
          photoDataUrl: compressed,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
      onProfileUpdated({ ...profile, photoDataUrl: compressed });
      showToast(`Profile photo updated (${formatBytesApprox(compressed)} saved in Firestore).`, 'success');
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Failed to upload photo.');
    } finally {
      setUploading(false);
    }
  };

  const handleRemovePhoto = async () => {
    if (!avatarUrl) return;
    setPhotoError(null);
    setUploading(true);
    try {
      const path = `users/${profile.uid}`;
      try {
        await updateDoc(doc(db, 'users', profile.uid), {
          photoDataUrl: '',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
      onProfileUpdated({ ...profile, photoDataUrl: '' });
      showToast('Profile photo removed.', 'success');
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Could not remove photo.');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = clipStr(displayName, 80);
    const cleanPhone = clipStr(phone, 30);
    const cleanSpec = clipStr(specialization, 100);
    const cleanBio = clipStr(bio, 500);
    if (!cleanName) {
      showToast('Display name cannot be empty.', 'error');
      return;
    }
    setSaving(true);
    try {
      const path = `users/${profile.uid}`;
      const patch: Record<string, unknown> = {
        displayName: cleanName,
        name: cleanName,
        phone: cleanPhone,
        updatedAt: serverTimestamp(),
      };
      if (isStaff) {
        patch.specialization = cleanSpec;
        patch.bio = cleanBio;
      }
      try {
        await updateDoc(doc(db, 'users', profile.uid), patch);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
      onProfileUpdated({
        ...profile,
        displayName: cleanName,
        name: cleanName,
        phone: cleanPhone,
        ...(isStaff ? { specialization: cleanSpec, bio: cleanBio } : {}),
      });
      showToast('Profile details saved.', 'success');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold tracking-[0.22em] text-zinc-500 uppercase">Account</p>
          <h1 className="font-display text-4xl sm:text-5xl tracking-wide leading-none mt-1">
            MY <span className="text-[#C6FF3E]">PROFILE</span>
          </h1>
          <p className="text-sm text-zinc-500 mt-2">
            Update your profile details and avatar stored directly in Cloud Firestore.
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-red-400/25 bg-red-400/10 text-red-300 text-xs font-bold hover:bg-red-400/20 transition"
        >
          <LogOut className="w-4 h-4" /> Log Out
        </button>
      </div>

      <ScrollReveal>
        <div className="grid lg:grid-cols-12 gap-5">
          {/* Avatar Card */}
          <TiltCard className="lg:col-span-5 bg-[#141416] border border-white/[0.07] rounded-3xl p-6 flex flex-col items-center text-center">
            <div className="relative group">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={profile.displayName}
                  className="w-28 h-28 rounded-full object-cover border-2 border-[#C6FF3E]"
                />
              ) : (
                <div className="w-28 h-28 rounded-full bg-gradient-to-br from-[#C6FF3E] to-emerald-400 grid place-items-center text-black font-display text-4xl tracking-wide border-2 border-white/10">
                  {getAvatarInitials(profile.name || profile.displayName)}
                </div>
              )}
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                aria-label="Upload profile photo"
                className="absolute bottom-0 right-0 w-10 h-10 rounded-full bg-[#C6FF3E] text-black grid place-items-center shadow-lg hover:bg-[#D4FF6B] disabled:opacity-60 transition"
              >
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
              </button>
            </div>

            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={e => void handlePhotoChange(e)}
              className="hidden"
            />

            <h2 className="font-display text-2xl mt-4 tracking-wide">
              {profile.name || profile.displayName}
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5 break-all">{profile.email}</p>

            <span className={`mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-extrabold uppercase tracking-wider ${roleInfo.badgeClass}`}>
              <ShieldCheck className="w-3.5 h-3.5" /> {roleInfo.label}
            </span>

            <p className="text-xs text-zinc-500 mt-3 leading-relaxed max-w-xs">{roleInfo.summary}</p>

            {avatarUrl && (
              <p className="text-[11px] text-zinc-500 mt-3">
                Stored in Firestore · {formatBytesApprox(avatarUrl)}
              </p>
            )}

            {photoError && (
              <p className="mt-3 text-xs text-red-300 bg-red-400/10 border border-red-400/25 rounded-xl px-3 py-2 w-full">
                {photoError}
              </p>
            )}

            <div className="mt-5 w-full flex gap-2">
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="flex-1 py-2.5 px-3 rounded-xl bg-[#C6FF3E] text-black text-xs font-extrabold hover:bg-[#D4FF6B] disabled:opacity-60 flex items-center justify-center gap-1.5 transition"
              >
                <Camera className="w-3.5 h-3.5" /> {avatarUrl ? 'Change Photo' : 'Upload Photo'}
              </button>
              {avatarUrl && (
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => void handleRemovePhoto()}
                  aria-label="Remove profile photo"
                  className="px-3 py-2.5 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-red-400/15 hover:text-red-300 hover:border-red-400/30 transition"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
            <p className="text-[10px] text-zinc-500 mt-2.5">
              JPG, PNG, or WebP · Auto-compressed inside Firestore.
            </p>
          </TiltCard>

          {/* Details Card */}
          <div className="lg:col-span-7 bg-[#141416] border border-white/[0.07] rounded-3xl p-6">
            <h3 className="font-display text-2xl tracking-wide">ACCOUNT DETAILS</h3>
            <p className="text-xs text-zinc-500 mt-1">Changes sync immediately to your Firestore profile.</p>

            <form onSubmit={e => void handleSave(e)} className="mt-5 space-y-4">
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  Display name
                </label>
                <div className="mt-1.5 flex items-center gap-2.5 rounded-xl bg-white/[0.04] border border-white/[0.09] px-3.5 py-2.5 focus-within:border-[#C6FF3E]/60 transition">
                  <User className="w-4 h-4 text-zinc-500 shrink-0" />
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={displayName}
                    onChange={e => setDisplayName(e.target.value)}
                    className="bg-transparent text-sm w-full"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  Phone number
                </label>
                <div className="mt-1.5 flex items-center gap-2.5 rounded-xl bg-white/[0.04] border border-white/[0.09] px-3.5 py-2.5 focus-within:border-[#C6FF3E]/60 transition">
                  <Phone className="w-4 h-4 text-zinc-500 shrink-0" />
                  <input
                    type="tel"
                    maxLength={30}
                    value={phone}
                    onChange={e => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="bg-transparent text-sm w-full placeholder:text-zinc-600"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  Email address
                </label>
                <div className="mt-1.5 flex items-center gap-2.5 rounded-xl bg-white/[0.03] border border-white/[0.07] px-3.5 py-2.5 opacity-80">
                  <Mail className="w-4 h-4 text-zinc-500 shrink-0" />
                  <span className="text-sm truncate flex-1">{profile.email}</span>
                </div>
              </div>

              {isStaff && (
                <>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                      Specialization
                    </label>
                    <input
                      type="text"
                      maxLength={100}
                      value={specialization}
                      onChange={e => setSpecialization(e.target.value)}
                      placeholder="e.g. Strength & Conditioning, HIIT, Fat Loss"
                      className="mt-1.5 w-full rounded-xl bg-white/[0.04] border border-white/[0.09] px-3.5 py-2.5 text-sm focus:border-[#C6FF3E]/60"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                      Bio
                    </label>
                    <textarea
                      rows={3}
                      maxLength={500}
                      value={bio}
                      onChange={e => setBio(e.target.value)}
                      placeholder="Short profile bio visible on the Trainers page..."
                      className="mt-1.5 w-full rounded-xl bg-white/[0.04] border border-white/[0.09] px-3.5 py-2.5 text-sm resize-none focus:border-[#C6FF3E]/60"
                    />
                  </div>
                </>
              )}

              {profile.role === 'client' && profile.plan && (
                <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">Active Plan</p>
                  <p className="text-sm font-bold mt-1">{profile.plan}</p>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2.5 rounded-xl bg-[#C6FF3E] text-black text-sm font-extrabold hover:bg-[#D4FF6B] disabled:opacity-60 flex items-center gap-2 transition"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      </ScrollReveal>
    </div>
  );
}
