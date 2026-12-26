import { useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  Building2,
  Camera,
  CheckCircle2,
  Clock,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Trash2,
} from 'lucide-react';
import {
  clipStr,
  compressAvatarToDataUrl,
  db,
  isSafeAvatarUrl,
} from '../firebase';
import type { GymSettings, UserProfile } from '../firebase';
import { ScrollReveal } from './MotionFX';

interface SettingsSectionProps {
  currentUser: UserProfile;
  settings: GymSettings;
  loading: boolean;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}

export function SettingsSection({
  currentUser,
  settings,
  loading,
  showToast,
}: SettingsSectionProps) {
  const [gymName, setGymName] = useState(settings.gymName || '');
  const [address, setAddress] = useState(settings.address || '');
  const [phone, setPhone] = useState(settings.phone || '');
  const [email, setEmail] = useState(settings.email || '');
  const [timings, setTimings] = useState(settings.timings || '');
  const [logoDataUrl, setLogoDataUrl] = useState(settings.logoDataUrl || '');
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [formError, setFormError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const handleLogoPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFormError('');
    setUploadingLogo(true);
    try {
      const compressed = await compressAvatarToDataUrl(file);
      setLogoDataUrl(compressed);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not process logo image.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanName = clipStr(gymName, 80);
    if (cleanName.length < 2) {
      setFormError('Gym name must be at least 2 characters.');
      return;
    }

    setSaving(true);
    try {
      await setDoc(doc(db, 'settings', 'gym'), {
        id: 'gym',
        gymName: cleanName,
        address: clipStr(address, 240),
        phone: clipStr(phone, 40),
        email: clipStr(email, 120),
        timings: clipStr(timings, 120),
        logoDataUrl: logoDataUrl || '',
        updatedBy: currentUser.uid,
        updatedAt: serverTimestamp(),
      });
      showToast('Gym settings saved and synced everywhere.', 'success');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-[#141416] border border-white/[0.07] rounded-3xl p-12 flex flex-col items-center justify-center gap-3 text-zinc-500">
        <Loader2 className="w-6 h-6 animate-spin text-[#C6FF3E]" />
        <p className="text-xs font-semibold">Loading gym settings...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <p className="text-[11px] font-bold tracking-[0.22em] text-zinc-500 uppercase">
          Gym Configuration
        </p>
        <h1 className="font-display text-4xl sm:text-5xl tracking-wide leading-none mt-1">
          GYM <span className="text-[#C6FF3E]">SETTINGS</span>
        </h1>
        <p className="text-sm text-zinc-500 mt-2">
          Saved permanently in Firestore and reflected across the sidebar, header, chatbot, and receipts.
        </p>
      </div>

      <ScrollReveal>
        <form
          onSubmit={handleSave}
          className="bg-[#141416] border border-white/[0.07] rounded-3xl p-6 sm:p-8 space-y-5"
        >
          {/* Logo upload */}
          <div className="flex flex-wrap items-center gap-5 pb-5 border-b border-white/[0.07]">
            {isSafeAvatarUrl(logoDataUrl) ? (
              <img
                src={logoDataUrl}
                alt={gymName || 'Gym logo'}
                className="w-20 h-20 rounded-2xl object-cover border-2 border-[#C6FF3E]"
              />
            ) : (
              <div className="w-20 h-20 rounded-2xl bg-white/[0.05] border border-dashed border-white/[0.2] grid place-items-center text-zinc-500">
                <Building2 className="w-8 h-8" />
              </div>
            )}
            <div>
              <p className="text-sm font-bold">Gym Logo</p>
              <p className="text-xs text-zinc-500 mt-0.5">
                JPG, PNG, or WebP · Auto-compressed inside Firestore.
              </p>
              <div className="flex flex-wrap items-center gap-2 mt-3">
                <button
                  type="button"
                  disabled={uploadingLogo}
                  onClick={() => fileRef.current?.click()}
                  className="px-3.5 py-2 rounded-xl border border-white/[0.12] bg-white/[0.05] hover:bg-white/[0.1] text-xs font-bold flex items-center gap-1.5"
                >
                  {uploadingLogo ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Camera className="w-3.5 h-3.5 text-[#C6FF3E]" />
                  )}
                  {logoDataUrl ? 'Change Logo' : 'Upload Logo'}
                </button>
                {logoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setLogoDataUrl('')}
                    className="px-3 py-2 rounded-xl border border-red-400/25 bg-red-400/10 text-red-300 text-xs font-bold flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleLogoPick}
                className="hidden"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-[#C6FF3E]" /> Gym Name *
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={gymName}
                onChange={e => setGymName(e.target.value)}
                placeholder="e.g. FORGE Fitness"
                className="mt-1.5 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm focus:border-[#C6FF3E]/60"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-[#C6FF3E]" /> Phone Number
              </label>
              <input
                type="tel"
                maxLength={40}
                value={phone}
                onChange={e => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="mt-1.5 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm focus:border-[#C6FF3E]/60"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-[#C6FF3E]" /> Contact Email
              </label>
              <input
                type="email"
                maxLength={120}
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="contact@yourgym.com"
                className="mt-1.5 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm focus:border-[#C6FF3E]/60"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#C6FF3E]" /> Timings
              </label>
              <input
                type="text"
                maxLength={120}
                value={timings}
                onChange={e => setTimings(e.target.value)}
                placeholder="e.g. Mon–Sun, 5:00 AM – 10:00 PM"
                className="mt-1.5 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm focus:border-[#C6FF3E]/60"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#C6FF3E]" /> Address
            </label>
            <textarea
              rows={2}
              maxLength={240}
              value={address}
              onChange={e => setAddress(e.target.value)}
              placeholder="Street address, area, city, pincode"
              className="mt-1.5 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm resize-none focus:border-[#C6FF3E]/60"
            />
          </div>

          {formError && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-3.5 py-2.5 text-xs font-semibold text-red-300">
              {formError}
            </div>
          )}

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-3 rounded-xl bg-[#C6FF3E] text-black text-xs font-extrabold hover:bg-[#D4FF6B] disabled:opacity-60 flex items-center gap-2"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              Save Settings
            </button>
          </div>
        </form>
      </ScrollReveal>
    </div>
  );
}
