import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import { LEAGUE } from '../constants/player';
import type { Player, RegistrationFormData } from '../types';

const COLLECTIONS = {
  USERS: 'users',
  PLAYERS: 'players',
  COUNTERS: 'counters',
  ADMINS: 'admins',
} as const;

function toDate(value: unknown): Date {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  if (typeof value === 'string') return new Date(value);
  return new Date();
}

function mapPlayer(id: string, data: Record<string, unknown>): Player {
  return {
    id,
    userId: data.userId as string,
    playerId: data.playerId as string,
    fullName: data.fullName as string,
    fatherName: data.fatherName as string,
    profileImage: data.profileImage as string | undefined,
    phone: data.phone as string,
    email: data.email as string,
    cnic: data.cnic as string,
    dateOfBirth: data.dateOfBirth as string,
    age: data.age as number,
    city: data.city as string,
    address: (data.address as string | undefined) || undefined,
    role: data.role as Player['role'],
    battingStyle: data.battingStyle as Player['battingStyle'],
    bowlingStyle: data.bowlingStyle as Player['bowlingStyle'],
    yearsOfExperience: data.yearsOfExperience as number,
    previousClub: data.previousClub as string | undefined,
    achievements: data.achievements as string | undefined,
    shirtNumber: (data.shirtNumber ?? data.jerseyNumber) as string | undefined,
    kitSize: (() => {
      const value = data.kitSize as string | undefined;
      if (
        value === 'S' ||
        value === 'M' ||
        value === 'L' ||
        value === 'XL' ||
        value === '2XL' ||
        value === '3XL' ||
        value === '4XL'
      ) {
        return value;
      }
      return undefined;
    })(),
    currentClub: data.currentClub as string | undefined,
    description: data.description as string | undefined,
    videoUrl: data.videoUrl as string | undefined,
    status: ((data.status as string) === 'SUSPENDED'
      ? 'REJECTED'
      : data.status) as Player['status'],
    category: (() => {
      const value = data.category as string | undefined;
      if (value === 'JUNIOR' || value === 'SENIOR' || value === 'EMERGING') {
        return value;
      }
      return undefined;
    })(),
    rejectionReason: data.rejectionReason as string | undefined,
    draftEligible: (data.draftEligible as boolean) ?? false,
    feeReceiptUrl: data.feeReceiptUrl as string | undefined,
    feeReceiptSubmittedAt: data.feeReceiptSubmittedAt
      ? toDate(data.feeReceiptSubmittedAt)
      : undefined,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
    approvedAt: data.approvedAt ? toDate(data.approvedAt) : undefined,
    approvedBy: data.approvedBy as string | undefined,
    rejectedAt: data.rejectedAt ? toDate(data.rejectedAt) : undefined,
    rejectedBy: data.rejectedBy as string | undefined,
  };
}

export async function registerPlayerAccount(
  email: string,
  password: string,
) {
  const cleanEmail = email.trim().toLowerCase();
  const credential = await createUserWithEmailAndPassword(
    auth,
    cleanEmail,
    password,
  );
  await setDoc(doc(db, COLLECTIONS.USERS, credential.user.uid), {
    email: cleanEmail,
    role: 'PLAYER',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return credential.user;
}

export async function loginPlayerAccount(email: string, password: string) {
  const cleanEmail = email.trim().toLowerCase();
  const credential = await signInWithEmailAndPassword(
    auth,
    cleanEmail,
    password,
  );
  return credential.user;
}

export async function signOutPlayerAccount(): Promise<void> {
  await signOut(auth);
}

export async function getUserRole(uid: string): Promise<string | null> {
  const [adminSnap, userSnap] = await Promise.all([
    getDoc(doc(db, COLLECTIONS.ADMINS, uid)).catch(() => null),
    getDoc(doc(db, COLLECTIONS.USERS, uid)).catch(() => null),
  ]);
  if (adminSnap?.exists()) {
    return (adminSnap.data().role as string | undefined) ?? 'SUPER_ADMIN';
  }
  if (userSnap?.exists()) {
    return (userSnap.data().role as string | undefined) ?? 'PLAYER';
  }
  return null;
}

export async function getPlayerByUserId(userId: string): Promise<Player | null> {
  const q = query(
    collection(db, COLLECTIONS.PLAYERS),
    where('userId', '==', userId),
    limit(1),
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const docSnap = snap.docs[0];
  return mapPlayer(docSnap.id, docSnap.data());
}

export async function checkDuplicateRegistration(
  phone: string,
  cnic: string,
  excludeUserId?: string,
): Promise<{ phoneExists: boolean; cnicExists: boolean }> {
  try {
    const [phoneSnap, cnicSnap] = await Promise.all([
      getDocs(query(collection(db, COLLECTIONS.PLAYERS), where('phone', '==', phone))),
      getDocs(query(collection(db, COLLECTIONS.PLAYERS), where('cnic', '==', cnic))),
    ]);

    const phoneExists = phoneSnap.docs.some(
      d => d.data().userId !== excludeUserId,
    );
    const cnicExists = cnicSnap.docs.some(
      d => d.data().userId !== excludeUserId,
    );

    return { phoneExists, cnicExists };
  } catch (err: unknown) {
    // Firestore rules restrict cross-user reads on players for non-admins.
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: string }).code)
        : '';
    if (code === 'permission-denied') {
      return { phoneExists: false, cnicExists: false };
    }
    throw err;
  }
}

export async function generatePlayerId(): Promise<string> {
  const counterRef = doc(db, COLLECTIONS.COUNTERS, 'playerId');
  return runTransaction(db, async transaction => {
    const counterDoc = await transaction.get(counterRef);
    const current = counterDoc.exists()
      ? (counterDoc.data().current as number)
      : 0;
    const next = current + 1;
    transaction.set(counterRef, { current: next }, { merge: true });
    return `${LEAGUE.idPrefix}-${String(next).padStart(3, '0')}`;
  });
}

export async function submitPlayerRegistration(
  userId: string,
  email: string,
  data: RegistrationFormData,
  profileImageUrl?: string,
): Promise<Player> {
  const existing = await getPlayerByUserId(userId);
  if (existing) {
    return existing;
  }

  // Ensure users/{uid} exists even if account was created before profile creation
  const userRef = doc(db, COLLECTIONS.USERS, userId);
  const userSnap = await getDoc(userRef).catch(() => null);
  if (userSnap && !userSnap.exists()) {
    await setDoc(userRef, {
      email,
      role: 'PLAYER',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const playerId = await generatePlayerId();
  const playerDocRef = doc(collection(db, COLLECTIONS.PLAYERS));

  const cleaned: Record<string, unknown> = {
    userId,
    playerId,
    fullName: data.fullName.trim(),
    fatherName: data.fatherName.trim(),
    phone: data.phone,
    email,
    cnic: data.cnic,
    dateOfBirth: data.dateOfBirth,
    age: data.age,
    city: data.city,
    address: data.address.trim(),
    role: data.role,
    battingStyle: data.battingStyle,
    bowlingStyle: data.bowlingStyle,
    yearsOfExperience: data.yearsOfExperience ?? 0,
    achievements: data.achievements?.trim() || null,
    shirtNumber: data.shirtNumber?.trim() || null,
    kitSize: data.kitSize ?? null,
    currentClub: data.currentClub?.trim() || null,
    description: data.description?.trim() || null,
    profileImage: profileImageUrl ?? null,
    status: 'PENDING',
    draftEligible: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await setDoc(playerDocRef, cleaned);

  return mapPlayer(playerDocRef.id, {
    ...cleaned,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
}

export async function updatePlayerRegistration(
  playerDocId: string,
  data: Partial<RegistrationFormData>,
  profileImageUrl?: string,
): Promise<void> {
  const updateData: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  (Object.keys(data) as Array<keyof RegistrationFormData>).forEach(key => {
    const value = data[key];
    updateData[key as string] = value === undefined ? null : value;
  });

  if (profileImageUrl !== undefined) {
    updateData.profileImage = profileImageUrl;
  }

  await updateDoc(doc(db, COLLECTIONS.PLAYERS, playerDocId), updateData);
}

export async function submitPaymentReceipt(
  playerDocId: string,
  receiptUrl: string,
): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.PLAYERS, playerDocId), {
    feeReceiptUrl: receiptUrl,
    feeReceiptSubmittedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}
