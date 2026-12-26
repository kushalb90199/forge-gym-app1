import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export function getSecondaryAuth() {
  const name = 'forge-staff-creator';
  const secondaryApp = getApps().some(a => a.name === name)
    ? getApp(name)
    : initializeApp(firebaseConfig, name);
  return getAuth(secondaryApp);
}

export const OWNER_EMAIL = 'kushalb90199@gmail.com';
export const MAX_AVATAR_DATA_URL_LENGTH = 120000;
const SAFE_DATA_URL_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export type UserRole = 'owner' | 'admin' | 'manager' | 'coach' | 'client';
export type UserStatus = 'active' | 'inactive';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';
export type PaymentMethod = 'Cash' | 'UPI' | 'Card';
export type AttendanceStatus = 'Present' | 'Absent';
export type MembershipHealth = 'active' | 'expiring' | 'expired' | 'pending' | 'rejected' | 'none';
export type NotificationType = 'signup' | 'payment' | 'expiring' | 'booking' | 'approval' | 'system';

export interface UserProfile {
  uid: string;
  displayName: string;
  name?: string;
  email: string;
  role: UserRole;
  status?: UserStatus;
  approvalStatus?: ApprovalStatus;
  photoDataUrl?: string;
  phone?: string;
  specialization?: string;
  bio?: string;
  trainerName?: string;
  plan?: string;
  planId?: string;
  planPrice?: number;
  planStartDate?: string;
  planExpiryDate?: string;
  assignedCoachId?: string;
  assignedCoachName?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface GymPlan {
  id: string;
  name: string;
  durationMonths: number;
  price: number;
  description?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface GymClassRecord {
  id: string;
  name: string;
  type: string;
  coachId: string;
  coachName: string;
  day: string;
  startTime: string;
  endTime: string;
  capacity: number;
  bookedCount: number;
  room?: string;
  description?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ClassBooking {
  id: string;
  classId: string;
  className: string;
  clientId: string;
  clientName: string;
  coachId: string;
  day: string;
  startTime: string;
  endTime: string;
  status: 'booked';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PaymentRecord {
  id: string;
  clientId: string;
  clientName: string;
  amount: number;
  date: string;
  method: PaymentMethod;
  plan: string;
  notes?: string;
  recordedBy: string;
  recordedByName?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AttendanceRecord {
  id: string;
  clientId: string;
  clientName: string;
  date: string;
  status: AttendanceStatus;
  checkInTime?: string;
  checkOutTime?: string;
  currentlyIn?: boolean;
  markedBy: string;
  markedByName?: string;
  assignedCoachId?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ClientWorkoutDiet {
  clientId: string;
  clientName?: string;
  coachId: string;
  coachName?: string;
  workout: string;
  diet: string;
  updatedAt?: Timestamp;
}

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  targetRoles: UserRole[];
  targetUid?: string;
  readBy: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface GymSettings {
  id: string;
  gymName: string;
  address: string;
  phone: string;
  email: string;
  timings: string;
  logoDataUrl?: string;
  updatedAt?: Timestamp;
  updatedBy?: string;
}

export const DEFAULT_GYM_SETTINGS: GymSettings = {
  id: 'gym',
  gymName: 'FORGE',
  address: '',
  phone: '',
  email: '',
  timings: '',
  logoDataUrl: '',
};

export const ROLE_META: Record<UserRole, { label: string; badgeClass: string; summary: string }> = {
  owner: {
    label: 'Owner',
    badgeClass: 'bg-[#C6FF3E] text-black border-[#C6FF3E]',
    summary: 'Full access to all settings, staff creation (including Admin), plans, classes, clients, and revenue.',
  },
  admin: {
    label: 'Admin',
    badgeClass: 'bg-amber-400/15 text-amber-300 border-amber-400/30',
    summary: 'Full operational access except cannot delete the Owner or create another Admin.',
  },
  manager: {
    label: 'Manager',
    badgeClass: 'bg-sky-400/15 text-sky-300 border-sky-400/30',
    summary: 'Manage classes, plans, clients, attendance, and payments. Cannot create staff.',
  },
  coach: {
    label: 'Coach',
    badgeClass: 'bg-purple-400/15 text-purple-300 border-purple-400/30',
    summary: 'View only your assigned clients, own classes, mark attendance, and assign workout/diet plans.',
  },
  client: {
    label: 'Client',
    badgeClass: 'bg-lime-400/15 text-lime-300 border-lime-400/25',
    summary: 'Book classes, manage bookings, check in/out, view your plan, coach, attendance, and payments.',
  },
};

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map(provider => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'settings', 'gym'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export async function createAppNotification(params: {
  type: NotificationType;
  title: string;
  body: string;
  targetRoles: UserRole[];
  targetUid?: string;
}): Promise<void> {
  try {
    const id = makeRecordId('NTF');
    await setDoc(doc(db, 'notifications', id), {
      id,
      type: params.type,
      title: clipStr(params.title, 100),
      body: clipStr(params.body, 280),
      targetRoles: params.targetRoles,
      targetUid: params.targetUid ? sanitizeId(params.targetUid) : '',
      readBy: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Notification write skipped:', err);
  }
}

export function isSafeAvatarUrl(val?: string | null): val is string {
  return Boolean(val && val.length <= MAX_AVATAR_DATA_URL_LENGTH && SAFE_DATA_URL_RE.test(val));
}

export function formatBytesApprox(dataUrl: string): string {
  const base64Part = dataUrl.split(',')[1] || '';
  const bytes = Math.round((base64Part.length * 3) / 4);
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.round(bytes / 1024)} KB`;
}

export async function compressAvatarToDataUrl(file: File): Promise<string> {
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) {
    throw new Error('Please choose a JPG, PNG, or WebP image.');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Image is too large. Please select a file under 15 MB.');
  }

  const bitmapUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read the selected image.'));
    };
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Selected file is not a valid image.'));
    el.src = bitmapUrl;
  });

  const cropSide = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - cropSide) / 2));
  const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - cropSide) / 2));

  const attempts: Array<{ size: number; quality: number }> = [
    { size: 256, quality: 0.78 },
    { size: 224, quality: 0.68 },
    { size: 192, quality: 0.58 },
    { size: 160, quality: 0.5 },
  ];

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas image compression is unavailable in this browser.');
  }

  for (const { size, quality } of attempts) {
    canvas.width = size;
    canvas.height = size;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#18181B';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, sx, sy, cropSide, cropSide, 0, 0, size, size);
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length <= 95000 && SAFE_DATA_URL_RE.test(dataUrl)) {
      return dataUrl;
    }
  }

  throw new Error('Could not compress the image small enough. Please try a simpler photo.');
}

export function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
}

export function clipStr(raw: string, max: number): string {
  return raw.trim().slice(0, max);
}

export function getTodayStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getNowTimeLabel(): string {
  return new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function getTodayHeaderLabel(): string {
  return new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getMonthPrefix(dateStr?: string): string {
  return (dateStr || getTodayStr()).slice(0, 7);
}

export function addMonthsToDate(startDateStr: string, months: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startDateStr);
  if (!match) return '';
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const target = new Date(year, monthIdx + Math.max(1, Math.round(months)), 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, lastDay));
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, '0');
  const d = String(target.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDaysLeft(expiryDate?: string): number | null {
  if (!expiryDate || !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) return null;
  const today = new Date(`${getTodayStr()}T00:00:00`);
  const expiry = new Date(`${expiryDate}T00:00:00`);
  const diffMs = expiry.getTime() - today.getTime();
  return Math.ceil(diffMs / 86400000);
}

export function getMembershipHealth(
  expiryDate?: string,
  approvalStatus?: ApprovalStatus,
): MembershipHealth {
  if (approvalStatus === 'rejected') return 'rejected';
  if (approvalStatus === 'pending' && !expiryDate) return 'pending';
  const days = getDaysLeft(expiryDate);
  if (days === null) return approvalStatus === 'pending' ? 'pending' : 'none';
  if (days < 0) return 'expired';
  if (days <= 7) return 'expiring';
  return 'active';
}

export function formatShortDate(dateStr?: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '—';
  const dt = new Date(`${dateStr}T00:00:00`);
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatTime12(hhmm?: string): string {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return hhmm || '—';
  const [hStr, mStr] = hhmm.split(':');
  let h = Number(hStr);
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${String(h).padStart(2, '0')}:${mStr} ${ampm}`;
}

export function makeRecordId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${rand}`;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function getAvatarInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map(w => w[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'FG'
  );
}

export function formatTimestampRelative(ts?: Timestamp): string {
  if (!ts) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts.toMillis()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}
