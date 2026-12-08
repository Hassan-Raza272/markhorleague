import { useEffect, useRef, useState } from 'react';
import { format } from 'date-fns';
import {
  AlertCircle,
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Edit3,
  Phone,
  RefreshCw,
  Send,
  User,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { StatusBadge } from '../StatusBadge';
import {
  BATTING_STYLES,
  BOWLING_STYLES,
  formatRegistrationFeeAmount,
  KIT_SIZE_LABELS,
  KIT_SIZES,
  PAKISTAN_CITIES,
  PLAYING_ROLES,
  REGISTRATION_FEE,
} from '../../constants/player';
import {
  calculateAge,
  formatCNIC,
  formatPhone,
  getKitSizeLabel,
  isEligibleAge,
  maxEligibleDobString,
  validateCNIC,
  validateImageFile,
  validatePhone,
} from '../../utils/playerValidation';
import {
  uploadPaymentReceipt,
  uploadProfileImage,
} from '../../services/cloudinaryService';
import {
  checkDuplicateRegistration,
  submitPaymentReceipt,
  updatePlayerRegistration,
} from '../../services/playerPortalService';
import type {
  BattingStyle,
  BowlingStyle,
  KitSize,
  Player,
  PlayingRole,
  RegistrationFormData,
} from '../../types';

interface PlayerDashboardProps {
  player: Player;
  userId: string;
  onRefresh: () => Promise<void>;
}

const STATUS_META = {
  PENDING: {
    title: 'Under Review',
    message: 'Your registration is currently under review by the MCL committee.',
    icon: Clock,
    ringClass: 'border-amber-400 text-amber-400',
  },
  APPROVED: {
    title: 'Approved!',
    message: 'Congratulations! Your MCL 2026-27 registration has been approved.',
    icon: CheckCircle2,
    ringClass: 'border-mcl-lime-500 text-mcl-lime-500',
  },
  REJECTED: {
    title: 'Rejected',
    message: 'Your registration has been rejected. See the reason below.',
    icon: XCircle,
    ringClass: 'border-red-400 text-red-400',
  },
} as const;

function ProfileRow({ label, value }: { label: string; value?: string | number }) {
  if (value === undefined || value === null || value === '') return null;
  return (
    <div className="flex items-center justify-between gap-4 py-2.5 border-b border-mcl-forest-700 last:border-b-0 text-sm">
      <span className="text-mcl-silver-400">{label}</span>
      <span className="text-mcl-silver-100 font-semibold text-right break-words">
        {value}
      </span>
    </div>
  );
}

export function PlayerDashboard({
  player,
  userId,
  onRefresh,
}: PlayerDashboardProps) {
  const [activeTab, setActiveTab] = useState<'status' | 'profile'>('status');
  const [refreshing, setRefreshing] = useState(false);

  // Payment receipt upload state
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const receiptInputRef = useRef<HTMLInputElement>(null);

  // Edit profile state
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState<Partial<RegistrationFormData>>({});
  const [newPhotoFile, setNewPhotoFile] = useState<File | null>(null);
  const [newPhotoPreview, setNewPhotoPreview] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');
  const photoInputRef = useRef<HTMLInputElement>(null);

  // Photo preview modal
  const [modalImage, setModalImage] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (receiptPreview) URL.revokeObjectURL(receiptPreview);
    };
  }, [receiptPreview]);

  useEffect(() => {
    return () => {
      if (newPhotoPreview) URL.revokeObjectURL(newPhotoPreview);
    };
  }, [newPhotoPreview]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
      toast.success('Status refreshed');
    } catch {
      toast.error('Could not refresh status');
    } finally {
      setRefreshing(false);
    }
  };

  const copyEasypaisa = async () => {
    try {
      await navigator.clipboard.writeText(REGISTRATION_FEE.easypaisaNumber);
      toast.success('Easypaisa number copied');
    } catch {
      toast.success(`Easypaisa: ${REGISTRATION_FEE.easypaisaNumber}`);
    }
  };

  const handleReceiptPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const validation = validateImageFile(file);
    if (!validation.valid) {
      toast.error(validation.error ?? 'Invalid image file.');
      return;
    }
    if (receiptPreview) URL.revokeObjectURL(receiptPreview);
    setReceiptFile(file);
    setReceiptPreview(URL.createObjectURL(file));
  };

  const handleSendReceipt = async () => {
    if (!receiptFile) return;
    setUploadingReceipt(true);
    try {
      const receiptUrl = await uploadPaymentReceipt(userId, receiptFile);
      await submitPaymentReceipt(player.id, receiptUrl);
      await onRefresh();
      if (receiptPreview) URL.revokeObjectURL(receiptPreview);
      setReceiptFile(null);
      setReceiptPreview(null);
      toast.success(
        'Payment receipt submitted! The MCL committee will verify it shortly.',
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Could not send payment receipt.',
      );
    } finally {
      setUploadingReceipt(false);
    }
  };

  const startEdit = () => {
    setEditForm({
      fullName: player.fullName,
      fatherName: player.fatherName,
      phone: player.phone,
      email: player.email,
      cnic: player.cnic,
      dateOfBirth: player.dateOfBirth,
      age: player.age,
      city: player.city,
      address: player.address ?? '',
      role: player.role,
      battingStyle: player.battingStyle,
      bowlingStyle: player.bowlingStyle,
      yearsOfExperience: player.yearsOfExperience,
      achievements: player.achievements ?? '',
      shirtNumber: player.shirtNumber ?? '',
      kitSize: player.kitSize,
      currentClub: player.currentClub ?? '',
      description: player.description ?? '',
    });
    if (newPhotoPreview) URL.revokeObjectURL(newPhotoPreview);
    setNewPhotoFile(null);
    setNewPhotoPreview(null);
    setEditError('');
    setEditing(true);
  };

  const handleEditPhotoPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const validation = validateImageFile(file);
    if (!validation.valid) {
      setEditError(validation.error ?? 'Invalid image.');
      return;
    }
    if (newPhotoPreview) URL.revokeObjectURL(newPhotoPreview);
    setNewPhotoFile(file);
    setNewPhotoPreview(URL.createObjectURL(file));
    setEditError('');
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditError('');

    if (!editForm.fullName?.trim() || !editForm.fatherName?.trim()) {
      setEditError('Name fields are required.');
      return;
    }
    if (!editForm.phone || !validatePhone(editForm.phone)) {
      setEditError('Phone number must be exactly 11 digits (03XXXXXXXXX).');
      return;
    }
    if (!editForm.cnic || !validateCNIC(editForm.cnic)) {
      setEditError('CNIC must be in format XXXXX-XXXXXXX-X.');
      return;
    }
    if (!editForm.dateOfBirth || !isEligibleAge(editForm.age)) {
      setEditError('Player must be older than 12 years.');
      return;
    }
    if (!editForm.city || !editForm.address?.trim() || !editForm.role) {
      setEditError('Please complete all required fields.');
      return;
    }
    if (!editForm.shirtNumber?.trim()) {
      setEditError('Shirt number is required.');
      return;
    }
    if (!editForm.kitSize) {
      setEditError('Please select your uniform size.');
      return;
    }

    setSavingEdit(true);
    try {
      const duplicates = await checkDuplicateRegistration(
        editForm.phone,
        editForm.cnic,
        userId,
      );
      if (duplicates.phoneExists) {
        setEditError('This phone number is already registered.');
        return;
      }
      if (duplicates.cnicExists) {
        setEditError('This CNIC already exists. Please use a different CNIC.');
        return;
      }

      let imageUrl: string | undefined;
      if (newPhotoFile) {
        imageUrl = await uploadProfileImage(userId, newPhotoFile);
      }

      const cleaned: Partial<RegistrationFormData> = {
        fullName: editForm.fullName.trim(),
        fatherName: editForm.fatherName.trim(),
        phone: editForm.phone,
        email: player.email,
        cnic: editForm.cnic,
        dateOfBirth: editForm.dateOfBirth,
        age: editForm.age ?? player.age,
        city: editForm.city,
        address: editForm.address.trim(),
        role: editForm.role,
        battingStyle: editForm.battingStyle,
        bowlingStyle: editForm.bowlingStyle,
        yearsOfExperience: editForm.yearsOfExperience ?? 0,
        achievements: editForm.achievements?.trim() || '',
        shirtNumber: editForm.shirtNumber.trim(),
        kitSize: editForm.kitSize,
        currentClub: editForm.currentClub?.trim() || '',
        description: editForm.description?.trim() || '',
      };

      await updatePlayerRegistration(player.id, cleaned, imageUrl);
      await onRefresh();
      setEditing(false);
      toast.success('Profile updated');
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Failed to save profile.',
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const statusKey =
    (player.status as string) === 'SUSPENDED' ? 'REJECTED' : player.status;
  const meta =
    STATUS_META[statusKey as keyof typeof STATUS_META] ?? STATUS_META.PENDING;
  const StatusIcon = meta.icon;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-mcl-forest-800 border border-mcl-forest-600">
          <button
            type="button"
            onClick={() => {
              setActiveTab('status');
              setEditing(false);
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition ${
              activeTab === 'status'
                ? 'bg-mcl-lime-500 text-mcl-forest-950 shadow'
                : 'text-mcl-silver-400 hover:text-white'
            }`}>
            <ClipboardList size={16} />
            Registration Status &amp; Fee
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition ${
              activeTab === 'profile'
                ? 'bg-mcl-lime-500 text-mcl-forest-950 shadow'
                : 'text-mcl-silver-400 hover:text-white'
            }`}>
            <User size={16} />
            My Profile
          </button>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-mcl-forest-800 border border-mcl-forest-600 text-xs font-bold text-mcl-silver-100 hover:border-mcl-lime-500/50 transition disabled:opacity-50">
          <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
          Refresh Status
        </button>
      </div>

      {activeTab === 'status' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Status Card */}
          <div className="admin-panel p-6 sm:p-8 flex flex-col items-center text-center">
            <div
              className={`w-20 h-20 rounded-full border-2 bg-mcl-forest-900 flex items-center justify-center mb-4 ${meta.ringClass}`}>
              <StatusIcon size={38} />
            </div>

            <h2 className="text-2xl font-extrabold text-white">{meta.title}</h2>
            <p className="text-sm text-mcl-silver-400 mt-2 leading-relaxed">
              {meta.message}
            </p>

            <div className="mt-4">
              <StatusBadge status={statusKey} />
            </div>

            <div className="w-full mt-6 rounded-xl bg-mcl-forest-900 border border-mcl-gold-500 p-4">
              <p className="text-[11px] uppercase tracking-widest text-mcl-silver-400 font-bold">
                MCL Player ID
              </p>
              <p className="text-2xl font-extrabold text-mcl-lime-500 mt-1 tracking-wider">
                {player.playerId}
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs text-mcl-silver-400 mt-4">
              <Calendar size={14} />
              <span>Submitted {format(player.createdAt, 'd MMM yyyy')}</span>
            </div>

            {player.status === 'REJECTED' && player.rejectionReason && (
              <div className="w-full mt-5 rounded-xl bg-red-500/12 border-l-4 border-red-500 p-4 text-left">
                <p className="text-xs font-bold uppercase text-red-300 mb-1">
                  Rejection Reason
                </p>
                <p className="text-sm text-red-100 leading-relaxed">
                  {player.rejectionReason}
                </p>
              </div>
            )}
          </div>

          {/* Fee Payment & Receipt Card */}
          <div className="admin-panel p-6 sm:p-8 border-mcl-gold-500/70 space-y-5">
            <div className="flex items-center gap-2.5">
              <Wallet size={22} className="text-mcl-gold-500" />
              <h3 className="text-lg font-extrabold text-white">
                Registration Fee Payment
              </h3>
            </div>

            <p className="text-sm text-mcl-silver-400 leading-relaxed">
              Please pay your MCL 2026-27 registration fee of{' '}
              <span className="text-mcl-gold-400 font-extrabold">
                {formatRegistrationFeeAmount()}
              </span>{' '}
              via Easypaisa, then upload and send your payment receipt below.
            </p>

            <div className="rounded-xl bg-mcl-forest-900 border border-mcl-forest-600 p-4 space-y-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-mcl-silver-400">
                  Registration Fee
                </p>
                <p className="text-2xl font-extrabold text-mcl-gold-400">
                  {formatRegistrationFeeAmount()}
                </p>
              </div>

              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-mcl-silver-400">
                  Easypaisa Number
                </p>
                <div className="flex items-center justify-between gap-2 mt-0.5">
                  <span className="text-xl font-extrabold text-mcl-lime-500 tracking-wide">
                    {REGISTRATION_FEE.easypaisaNumber}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={copyEasypaisa}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-mcl-forest-800 border border-mcl-forest-600 text-xs font-bold text-mcl-silver-100 hover:border-mcl-lime-500/50 transition">
                      <Copy size={13} />
                      Copy
                    </button>
                    <a
                      href={`tel:${REGISTRATION_FEE.easypaisaNumber}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-mcl-forest-800 border border-mcl-forest-600 text-xs font-bold text-mcl-lime-500 hover:border-mcl-lime-500/50 transition">
                      <Phone size={13} />
                      Call
                    </a>
                  </div>
                </div>
              </div>

              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-mcl-silver-400">
                  Account Title
                </p>
                <p className="text-sm font-bold text-mcl-gold-400">
                  {REGISTRATION_FEE.accountTitle}
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-mcl-gold-500/12 border border-mcl-gold-500/35 p-3.5 flex items-start gap-2.5">
              <AlertCircle
                size={18}
                className="text-mcl-gold-400 shrink-0 mt-0.5"
              />
              <p className="text-xs text-mcl-gold-400 font-semibold leading-relaxed">
                If you do not pay the registration fee, you will not be eligible
                for the MCL draft.
              </p>
            </div>

            {player.feeReceiptUrl && (
              <div className="rounded-xl bg-mcl-lime-500/10 border border-mcl-lime-500/35 p-4 space-y-2.5">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={18} className="text-mcl-lime-500" />
                  <span className="text-sm font-extrabold text-mcl-lime-500">
                    Receipt Submitted
                  </span>
                </div>
                {player.feeReceiptSubmittedAt && (
                  <p className="text-xs text-mcl-silver-400">
                    Sent on {format(player.feeReceiptSubmittedAt, 'd MMM yyyy, h:mm a')}
                  </p>
                )}
                <img
                  src={player.feeReceiptUrl}
                  alt="Submitted payment receipt"
                  onClick={() => setModalImage(player.feeReceiptUrl!)}
                  className="w-full h-44 object-cover rounded-lg border border-mcl-forest-600 cursor-pointer"
                />
                <p className="text-xs text-mcl-silver-400">
                  Your receipt is with the MCL committee for verification. You
                  may upload a new receipt if needed.
                </p>
              </div>
            )}

            <div>
              <label className="admin-label">
                {player.feeReceiptUrl
                  ? 'Upload New Receipt (Optional)'
                  : 'Payment Receipt'}
              </label>
              <input
                ref={receiptInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleReceiptPick}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => receiptInputRef.current?.click()}
                className="w-full rounded-xl border border-dashed border-mcl-forest-600 hover:border-mcl-lime-500/60 bg-mcl-forest-900 overflow-hidden transition">
                {receiptPreview ? (
                  <img
                    src={receiptPreview}
                    alt="Receipt preview"
                    className="w-full h-44 object-cover"
                  />
                ) : (
                  <div className="h-36 flex flex-col items-center justify-center gap-2 p-4 text-mcl-silver-400">
                    <Camera size={28} className="text-mcl-lime-500" />
                    <span className="text-sm font-semibold">
                      Click to upload receipt screenshot
                    </span>
                  </div>
                )}
              </button>
            </div>

            {receiptFile && (
              <button
                type="button"
                onClick={handleSendReceipt}
                disabled={uploadingReceipt}
                className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-mcl-lime-500 hover:bg-mcl-lime-400 text-mcl-forest-950 font-extrabold transition disabled:opacity-50">
                <Send size={16} />
                {uploadingReceipt ? 'Uploading Receipt...' : 'Send Receipt'}
              </button>
            )}
          </div>
        </div>
      )}

      {activeTab === 'profile' && !editing && (
        <div className="space-y-6">
          {/* Hero Card */}
          <div className="admin-panel p-6 sm:p-8 flex flex-col items-center text-center">
            {player.profileImage ? (
              <img
                src={player.profileImage}
                alt={player.fullName}
                onClick={() => setModalImage(player.profileImage!)}
                className="w-28 h-28 rounded-full object-cover border-3 border-mcl-gold-500 mb-4 cursor-pointer hover:scale-105 transition"
              />
            ) : (
              <div className="w-28 h-28 rounded-full bg-mcl-forest-700 border-2 border-mcl-lime-500 flex items-center justify-center text-4xl font-extrabold text-mcl-lime-500 mb-4">
                {player.fullName.charAt(0).toUpperCase()}
              </div>
            )}

            <h2 className="text-2xl font-extrabold text-white">
              {player.fullName}
            </h2>
            <p className="text-sm text-mcl-silver-400 mt-1">
              s/o {player.fatherName}
            </p>

            <div className="mt-4 px-5 py-2.5 rounded-xl bg-mcl-forest-900 border border-mcl-gold-500">
              <p className="text-[10px] uppercase tracking-widest text-mcl-silver-400 font-bold">
                MCL Player ID
              </p>
              <p className="text-lg font-extrabold text-mcl-lime-500 tracking-wider">
                {player.playerId}
              </p>
            </div>

            <div className="mt-4">
              <StatusBadge status={statusKey} />
            </div>

            <button
              type="button"
              onClick={startEdit}
              className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-mcl-lime-500/60 text-mcl-lime-500 font-bold text-sm hover:bg-mcl-lime-500/10 transition">
              <Edit3 size={16} />
              Edit Profile
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="admin-panel p-6">
              <h3 className="text-base font-extrabold text-white mb-3">
                Cricket Profile
              </h3>
              <ProfileRow label="Role" value={player.role} />
              <ProfileRow label="Batting Style" value={player.battingStyle} />
              <ProfileRow label="Bowling Style" value={player.bowlingStyle} />
              <ProfileRow
                label="Experience"
                value={`${player.yearsOfExperience} Years`}
              />
              <ProfileRow label="Current Club" value={player.currentClub} />
              <ProfileRow label="Shirt Number" value={player.shirtNumber} />
              <ProfileRow
                label="Uniform Size"
                value={
                  player.kitSize ? getKitSizeLabel(player.kitSize) : undefined
                }
              />
              <ProfileRow label="Achievements" value={player.achievements} />
              <ProfileRow label="Description" value={player.description} />
            </div>

            <div className="admin-panel p-6">
              <h3 className="text-base font-extrabold text-white mb-3">
                Personal Info
              </h3>
              <ProfileRow label="Phone" value={player.phone} />
              <ProfileRow label="Email" value={player.email} />
              <ProfileRow label="CNIC" value={player.cnic} />
              <ProfileRow label="Date of Birth" value={player.dateOfBirth} />
              <ProfileRow label="Age" value={player.age} />
              <ProfileRow label="City" value={player.city} />
              <ProfileRow label="Address" value={player.address} />
              <ProfileRow
                label="Registered"
                value={format(player.createdAt, 'd MMM yyyy')}
              />
            </div>
          </div>
        </div>
      )}

      {activeTab === 'profile' && editing && (
        <form onSubmit={saveEdit} className="admin-panel p-6 sm:p-8 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-extrabold text-white">Edit Profile</h2>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="text-sm font-bold text-mcl-silver-400 hover:text-white">
              Cancel
            </button>
          </div>

          <div className="flex flex-col items-center gap-2">
            <input
              ref={photoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleEditPhotoPick}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="relative w-28 h-28 rounded-full overflow-hidden border-2 border-mcl-gold-500">
              {newPhotoPreview || player.profileImage ? (
                <img
                  src={newPhotoPreview ?? player.profileImage}
                  alt="Profile"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-mcl-forest-900 flex items-center justify-center text-mcl-lime-500 text-xs font-bold">
                  Change Photo
                </div>
              )}
            </button>
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="text-xs font-bold text-mcl-lime-500 hover:underline">
              Change Profile Photo
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="admin-label">Full Name *</label>
              <input
                type="text"
                value={editForm.fullName ?? ''}
                onChange={e =>
                  setEditForm(prev => ({ ...prev, fullName: e.target.value }))
                }
                className="admin-input"
              />
            </div>

            <div>
              <label className="admin-label">Father&apos;s Name *</label>
              <input
                type="text"
                value={editForm.fatherName ?? ''}
                onChange={e =>
                  setEditForm(prev => ({ ...prev, fatherName: e.target.value }))
                }
                className="admin-input"
              />
            </div>

            <div>
              <label className="admin-label">Phone *</label>
              <input
                type="tel"
                maxLength={11}
                value={editForm.phone ?? ''}
                onChange={e =>
                  setEditForm(prev => ({
                    ...prev,
                    phone: formatPhone(e.target.value),
                  }))
                }
                className="admin-input"
              />
            </div>

            <div>
              <label className="admin-label">CNIC *</label>
              <input
                type="text"
                maxLength={15}
                value={editForm.cnic ?? ''}
                onChange={e =>
                  setEditForm(prev => ({
                    ...prev,
                    cnic: formatCNIC(e.target.value),
                  }))
                }
                className="admin-input"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="admin-label">Date of Birth *</label>
                <input
                  type="date"
                  min="1960-01-01"
                  max={maxEligibleDobString()}
                  value={editForm.dateOfBirth ?? ''}
                  onChange={e => {
                    const dob = e.target.value;
                    setEditForm(prev => ({
                      ...prev,
                      dateOfBirth: dob,
                      age: dob ? calculateAge(dob) : 0,
                    }));
                  }}
                  className="admin-input"
                />
              </div>
              <div>
                <label className="admin-label">Age</label>
                <input
                  type="text"
                  readOnly
                  value={editForm.age ? String(editForm.age) : ''}
                  className="admin-input text-center opacity-80"
                />
              </div>
            </div>

            <div>
              <label className="admin-label">City *</label>
              <select
                value={editForm.city ?? ''}
                onChange={e =>
                  setEditForm(prev => ({ ...prev, city: e.target.value }))
                }
                className="admin-input">
                <option value="">Select city</option>
                {PAKISTAN_CITIES.map(city => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="admin-label">Address *</label>
              <textarea
                rows={2}
                value={editForm.address ?? ''}
                onChange={e =>
                  setEditForm(prev => ({ ...prev, address: e.target.value }))
                }
                className="admin-input resize-none"
              />
            </div>

            <div>
              <label className="admin-label">Playing Role *</label>
              <select
                value={editForm.role ?? ''}
                onChange={e =>
                  setEditForm(prev => ({
                    ...prev,
                    role: e.target.value as PlayingRole,
                  }))
                }
                className="admin-input">
                {PLAYING_ROLES.map(r => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="admin-label">Batting Style *</label>
              <select
                value={editForm.battingStyle ?? ''}
                onChange={e =>
                  setEditForm(prev => ({
                    ...prev,
                    battingStyle: e.target.value as BattingStyle,
                  }))
                }
                className="admin-input">
                {BATTING_STYLES.map(b => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="admin-label">Bowling Style *</label>
              <select
                value={editForm.bowlingStyle ?? ''}
                onChange={e =>
                  setEditForm(prev => ({
                    ...prev,
                    bowlingStyle: e.target.value as BowlingStyle,
                  }))
                }
                className="admin-input">
                {BOWLING_STYLES.map(b => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="admin-label">Years of Experience</label>
              <input
                type="number"
                min={0}
                value={
                  editForm.yearsOfExperience !== undefined
                    ? String(editForm.yearsOfExperience)
                    : ''
                }
                onChange={e =>
                  setEditForm(prev => ({
                    ...prev,
                    yearsOfExperience: parseInt(e.target.value, 10) || 0,
                  }))
                }
                className="admin-input"
              />
            </div>

            <div>
              <label className="admin-label">Shirt Number *</label>
              <input
                type="text"
                inputMode="numeric"
                value={editForm.shirtNumber ?? ''}
                onChange={e =>
                  setEditForm(prev => ({
                    ...prev,
                    shirtNumber: e.target.value.replace(/[^\d]/g, '').slice(0, 3),
                  }))
                }
                className="admin-input"
              />
            </div>

            <div>
              <label className="admin-label">Uniform Size *</label>
              <select
                value={editForm.kitSize ?? ''}
                onChange={e =>
                  setEditForm(prev => ({
                    ...prev,
                    kitSize: e.target.value as KitSize,
                  }))
                }
                className="admin-input">
                <option value="">Select uniform size</option>
                {KIT_SIZES.map(size => (
                  <option key={size} value={size}>
                    {KIT_SIZE_LABELS[size]} ({size})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="admin-label">Current Club</label>
              <input
                type="text"
                value={editForm.currentClub ?? ''}
                onChange={e =>
                  setEditForm(prev => ({
                    ...prev,
                    currentClub: e.target.value,
                  }))
                }
                className="admin-input"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="admin-label">Achievements</label>
              <textarea
                rows={2}
                value={editForm.achievements ?? ''}
                onChange={e =>
                  setEditForm(prev => ({
                    ...prev,
                    achievements: e.target.value,
                  }))
                }
                className="admin-input resize-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="admin-label">Description</label>
              <textarea
                rows={3}
                value={editForm.description ?? ''}
                onChange={e =>
                  setEditForm(prev => ({
                    ...prev,
                    description: e.target.value,
                  }))
                }
                className="admin-input resize-none"
              />
            </div>
          </div>

          {editError && (
            <p className="text-sm text-red-400 font-medium bg-red-500/10 border border-red-500/30 rounded-xl px-3.5 py-2.5">
              {editError}
            </p>
          )}

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="px-5 py-2.5 rounded-xl border border-mcl-forest-600 text-mcl-silver-100 font-bold">
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingEdit}
              className="px-6 py-2.5 rounded-xl bg-mcl-lime-500 hover:bg-mcl-lime-400 text-mcl-forest-950 font-extrabold transition disabled:opacity-50">
              {savingEdit ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      )}

      {/* Full Image Preview Modal */}
      {modalImage && (
        <div
          onClick={() => setModalImage(null)}
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <button
            type="button"
            onClick={() => setModalImage(null)}
            aria-label="Close image preview"
            className="absolute top-4 right-4 p-2 rounded-full bg-mcl-forest-800 text-white hover:bg-mcl-forest-700">
            <X size={20} />
          </button>
          <img
            src={modalImage}
            alt="Preview"
            className="max-w-full max-h-[85vh] rounded-2xl object-contain border border-mcl-gold-500"
          />
        </div>
      )}
    </div>
  );
}
