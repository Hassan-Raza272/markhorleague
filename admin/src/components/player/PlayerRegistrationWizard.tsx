import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Upload,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  BATTING_STYLES,
  BOWLING_STYLES,
  KIT_SIZE_LABELS,
  KIT_SIZES,
  PAKISTAN_CITIES,
  PLAYING_ROLES,
} from '../../constants/player';
import {
  calculateAge,
  formatCNIC,
  formatPhone,
  getKitSizeLabel,
  maxEligibleDobString,
  validateAdditionalInfo,
  validateCricketInfo,
  validateImageFile,
  validatePersonalInfo,
} from '../../utils/playerValidation';
import { uploadProfileImage } from '../../services/cloudinaryService';
import {
  checkDuplicateRegistration,
  submitPlayerRegistration,
} from '../../services/playerPortalService';
import type {
  BattingStyle,
  BowlingStyle,
  KitSize,
  LeagueSettings,
  Player,
  PlayingRole,
  RegistrationFormData,
} from '../../types';

interface PlayerRegistrationWizardProps {
  userId: string;
  userEmail: string;
  settings?: LeagueSettings;
  onSubmitted: (player: Player) => void;
}

const STEPS = [
  { id: 1, label: 'Personal Info' },
  { id: 2, label: 'Cricket Info' },
  { id: 3, label: 'Kit & Info' },
  { id: 4, label: 'Confirm' },
];

function ReviewRow({ label, value }: { label: string; value?: string | number }) {
  if (value === undefined || value === null || value === '') return null;
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 border-b border-mcl-forest-700 last:border-b-0 text-sm">
      <span className="text-mcl-silver-400">{label}</span>
      <span className="text-mcl-silver-100 font-semibold text-right break-words">
        {value}
      </span>
    </div>
  );
}

export function PlayerRegistrationWizard({
  userId,
  userEmail,
  settings,
  onSubmitted,
}: PlayerRegistrationWizardProps) {
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState<Partial<RegistrationFormData>>({
    email: userEmail,
  });
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const registrationClosed = settings?.registrationOpen === false;

  useEffect(() => {
    setFormData(prev =>
      prev.email === userEmail ? prev : { ...prev, email: userEmail },
    );
  }, [userEmail]);

  useEffect(() => {
    return () => {
      if (imagePreview) {
        URL.revokeObjectURL(imagePreview);
      }
    };
  }, [imagePreview]);

  const updateForm = (patch: Partial<RegistrationFormData>) => {
    setFormData(prev => ({
      ...prev,
      ...patch,
      email: userEmail || patch.email || prev.email,
    }));
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const validation = validateImageFile(file);
    if (!validation.valid) {
      setErrors(prev => ({
        ...prev,
        profileImage: validation.error ?? 'Invalid image.',
      }));
      toast.error(validation.error ?? 'Invalid image.');
      return;
    }
    if (imagePreview) {
      URL.revokeObjectURL(imagePreview);
    }
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    setErrors(prev => {
      const next = { ...prev };
      delete next.profileImage;
      return next;
    });
  };

  const validateCurrentStep = (): boolean => {
    let stepErrors: Record<string, string> = {};
    if (step === 1) {
      stepErrors = validatePersonalInfo(formData, !!imageFile);
    } else if (step === 2) {
      stepErrors = validateCricketInfo(formData);
    } else if (step === 3) {
      stepErrors = validateAdditionalInfo(formData);
    } else if (step === 4 && !confirmed) {
      stepErrors.confirm = 'Please confirm your information.';
    }
    setErrors(stepErrors);
    return Object.keys(stepErrors).length === 0;
  };

  const handleNext = async () => {
    if (!validateCurrentStep()) {
      toast.error('Please fix the highlighted fields.');
      return;
    }

    if (step === 1) {
      setLoading(true);
      setStatusMessage('Validating details...');
      try {
        const duplicates = await checkDuplicateRegistration(
          formData.phone!,
          formData.cnic!,
          userId,
        );
        if (duplicates.phoneExists) {
          setErrors({ phone: 'This phone number is already registered.' });
          return;
        }
        if (duplicates.cnicExists) {
          setErrors({
            cnic: 'This CNIC already exists. Please use a different CNIC.',
          });
          return;
        }
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : 'Could not validate details.',
        );
        return;
      } finally {
        setLoading(false);
        setStatusMessage('');
      }
    }

    if (step < 4) {
      setStep(step + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      await handleSubmit();
    }
  };

  const handleBack = () => {
    if (step > 1) {
      setErrors({});
      setStep(step - 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSubmit = async () => {
    if (registrationClosed) {
      toast.error('Registration is currently closed.');
      return;
    }
    if (!validateCurrentStep()) return;

    const imageValidation = validateImageFile(imageFile);
    if (!imageValidation.valid || !imageFile) {
      setErrors({ profileImage: imageValidation.error ?? 'Profile photo is required.' });
      setStep(1);
      return;
    }

    setLoading(true);
    try {
      setStatusMessage('Checking registration...');
      const duplicates = await checkDuplicateRegistration(
        formData.phone!,
        formData.cnic!,
        userId,
      );
      if (duplicates.phoneExists) {
        setErrors({ phone: 'This phone number is already registered.' });
        setStep(1);
        return;
      }
      if (duplicates.cnicExists) {
        setErrors({
          cnic: 'This CNIC already exists. Please use a different CNIC.',
        });
        setStep(1);
        return;
      }

      setStatusMessage('Uploading profile photo...');
      const imageUrl = await uploadProfileImage(userId, imageFile);

      setStatusMessage('Submitting registration...');
      const createdPlayer = await submitPlayerRegistration(
        userId,
        userEmail || formData.email!,
        formData as RegistrationFormData,
        imageUrl,
      );

      toast.success(
        `Registration submitted! Your MCL Player ID is ${createdPlayer.playerId}`,
      );
      onSubmitted(createdPlayer);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to submit registration.',
      );
    } finally {
      setLoading(false);
      setStatusMessage('');
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {registrationClosed && (
        <div className="rounded-xl bg-red-500/15 border border-red-500/40 p-4 flex items-start gap-3">
          <AlertCircle size={20} className="text-red-400 shrink-0 mt-0.5" />
          <p className="text-sm font-semibold text-red-200">
            Player registration for MCL 2026-27 is currently closed. Submissions are disabled.
          </p>
        </div>
      )}

      {/* Step Indicator */}
      <div className="admin-panel p-4 sm:p-5">
        <div className="grid grid-cols-4 gap-2">
          {STEPS.map(item => {
            const active = item.id === step;
            const done = item.id < step;
            return (
              <div key={item.id} className="flex flex-col items-center text-center gap-1.5">
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-extrabold border-2 transition ${
                    done
                      ? 'bg-mcl-lime-500 border-mcl-lime-500 text-mcl-forest-950'
                      : active
                        ? 'bg-mcl-lime-500/15 border-mcl-lime-500 text-mcl-lime-500'
                        : 'bg-mcl-forest-900 border-mcl-forest-600 text-mcl-silver-400'
                  }`}>
                  {done ? <Check size={16} /> : item.id}
                </div>
                <span
                  className={`text-[11px] sm:text-xs font-bold ${
                    active || done ? 'text-white' : 'text-mcl-silver-400'
                  }`}>
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Step Card */}
      <div className="admin-panel p-6 sm:p-8 space-y-6">
        {step === 1 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-xl font-extrabold text-white">
                Personal Information
              </h2>
              <p className="text-sm text-mcl-silver-400 mt-1">
                Enter your personal details. Fields marked * are required.
              </p>
            </div>

            {/* Profile Photo */}
            <div className="flex flex-col items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImagePick}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="group relative w-32 h-32 rounded-full overflow-hidden focus:outline-none focus:ring-2 focus:ring-mcl-lime-500">
                {imagePreview ? (
                  <>
                    <img
                      src={imagePreview}
                      alt="Profile preview"
                      className="w-full h-full object-cover border-3 border-mcl-gold-500 rounded-full"
                    />
                    <span className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition flex flex-col items-center justify-center text-xs font-bold text-white gap-1">
                      <Upload size={16} />
                      Change Photo
                    </span>
                  </>
                ) : (
                  <div className="w-full h-full rounded-full bg-mcl-forest-900 border-2 border-dashed border-mcl-lime-500 flex flex-col items-center justify-center gap-1.5 text-mcl-lime-500 hover:bg-mcl-forest-700/60 transition px-3 text-center">
                    <Camera size={26} />
                    <span className="text-xs font-bold leading-tight">
                      Add Profile Photo *
                    </span>
                  </div>
                )}
              </button>
              <p className="text-xs text-mcl-silver-400">
                JPEG, PNG, or WebP · Max 5MB
              </p>
              {errors.profileImage && (
                <p className="text-xs text-red-400 font-semibold">
                  {errors.profileImage}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="admin-label">Full Name *</label>
                <input
                  type="text"
                  value={formData.fullName ?? ''}
                  onChange={e => updateForm({ fullName: e.target.value })}
                  placeholder="Enter your full name"
                  className="admin-input"
                />
                {errors.fullName && (
                  <p className="text-xs text-red-400 mt-1">{errors.fullName}</p>
                )}
              </div>

              <div>
                <label className="admin-label">Father&apos;s Name *</label>
                <input
                  type="text"
                  value={formData.fatherName ?? ''}
                  onChange={e => updateForm({ fatherName: e.target.value })}
                  placeholder="Enter father's name"
                  className="admin-input"
                />
                {errors.fatherName && (
                  <p className="text-xs text-red-400 mt-1">{errors.fatherName}</p>
                )}
              </div>

              <div>
                <label className="admin-label">Phone Number *</label>
                <input
                  type="tel"
                  value={formData.phone ?? ''}
                  onChange={e => updateForm({ phone: formatPhone(e.target.value) })}
                  placeholder="03XXXXXXXXX"
                  maxLength={11}
                  className="admin-input"
                />
                {errors.phone && (
                  <p className="text-xs text-red-400 mt-1">{errors.phone}</p>
                )}
              </div>

              <div>
                <label className="admin-label">Email *</label>
                <input
                  type="email"
                  value={formData.email ?? userEmail}
                  readOnly
                  className="admin-input opacity-75 cursor-not-allowed"
                />
                <p className="text-[11px] text-mcl-silver-400 mt-1">
                  This is the email you used to sign up.
                </p>
              </div>

              <div>
                <label className="admin-label">CNIC *</label>
                <input
                  type="text"
                  value={formData.cnic ?? ''}
                  onChange={e => updateForm({ cnic: formatCNIC(e.target.value) })}
                  placeholder="XXXXX-XXXXXXX-X"
                  maxLength={15}
                  className="admin-input"
                />
                {errors.cnic && (
                  <p className="text-xs text-red-400 mt-1">{errors.cnic}</p>
                )}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="admin-label">Date of Birth *</label>
                  <input
                    type="date"
                    value={formData.dateOfBirth ?? ''}
                    min="1960-01-01"
                    max={maxEligibleDobString()}
                    onChange={e => {
                      const dob = e.target.value;
                      updateForm({
                        dateOfBirth: dob,
                        age: dob ? calculateAge(dob) : 0,
                      });
                    }}
                    className="admin-input"
                  />
                  {errors.dateOfBirth && (
                    <p className="text-xs text-red-400 mt-1">
                      {errors.dateOfBirth}
                    </p>
                  )}
                  {errors.age && (
                    <p className="text-xs text-red-400 mt-1">{errors.age}</p>
                  )}
                </div>

                <div>
                  <label className="admin-label">Age</label>
                  <input
                    type="text"
                    value={formData.age ? String(formData.age) : ''}
                    readOnly
                    placeholder="—"
                    className="admin-input text-center opacity-80 cursor-not-allowed"
                  />
                </div>
              </div>

              <div>
                <label className="admin-label">City *</label>
                <select
                  value={formData.city ?? ''}
                  onChange={e => updateForm({ city: e.target.value })}
                  className="admin-input">
                  <option value="">Select city</option>
                  {PAKISTAN_CITIES.map(city => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>
                {errors.city && (
                  <p className="text-xs text-red-400 mt-1">{errors.city}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="admin-label">Address *</label>
                <textarea
                  rows={3}
                  value={formData.address ?? ''}
                  onChange={e => updateForm({ address: e.target.value })}
                  placeholder="Enter your residential address"
                  className="admin-input resize-none"
                />
                {errors.address && (
                  <p className="text-xs text-red-400 mt-1">{errors.address}</p>
                )}
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-xl font-extrabold text-white">
                Cricket Information
              </h2>
              <p className="text-sm text-mcl-silver-400 mt-1">
                Tell us about your cricket skills and experience.
              </p>
            </div>

            <div>
              <label className="admin-label">Playing Role *</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {PLAYING_ROLES.map(role => {
                  const selected = formData.role === role;
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() => updateForm({ role: role as PlayingRole })}
                      className={`py-3 px-3 rounded-xl border text-sm font-bold transition ${
                        selected
                          ? 'bg-mcl-lime-500/15 border-mcl-lime-500 text-mcl-lime-400'
                          : 'bg-mcl-forest-900 border-mcl-forest-600 text-mcl-silver-100 hover:border-mcl-lime-500/50'
                      }`}>
                      {role}
                    </button>
                  );
                })}
              </div>
              {errors.role && (
                <p className="text-xs text-red-400 mt-1">{errors.role}</p>
              )}
            </div>

            <div>
              <label className="admin-label">Batting Style *</label>
              <div className="grid grid-cols-2 gap-3">
                {BATTING_STYLES.map(style => {
                  const selected = formData.battingStyle === style;
                  return (
                    <button
                      key={style}
                      type="button"
                      onClick={() =>
                        updateForm({ battingStyle: style as BattingStyle })
                      }
                      className={`py-3 px-4 rounded-xl border text-sm font-bold transition ${
                        selected
                          ? 'bg-mcl-lime-500/15 border-mcl-lime-500 text-mcl-lime-400'
                          : 'bg-mcl-forest-900 border-mcl-forest-600 text-mcl-silver-100 hover:border-mcl-lime-500/50'
                      }`}>
                      {style}
                    </button>
                  );
                })}
              </div>
              {errors.battingStyle && (
                <p className="text-xs text-red-400 mt-1">{errors.battingStyle}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="admin-label">Bowling Style *</label>
                <select
                  value={formData.bowlingStyle ?? ''}
                  onChange={e =>
                    updateForm({
                      bowlingStyle: e.target.value as BowlingStyle,
                    })
                  }
                  className="admin-input">
                  <option value="">Select bowling style</option>
                  {BOWLING_STYLES.map(style => (
                    <option key={style} value={style}>
                      {style}
                    </option>
                  ))}
                </select>
                {errors.bowlingStyle && (
                  <p className="text-xs text-red-400 mt-1">
                    {errors.bowlingStyle}
                  </p>
                )}
              </div>

              <div>
                <label className="admin-label">Years of Experience *</label>
                <input
                  type="number"
                  min={0}
                  max={40}
                  value={
                    formData.yearsOfExperience !== undefined
                      ? String(formData.yearsOfExperience)
                      : ''
                  }
                  onChange={e =>
                    updateForm({
                      yearsOfExperience:
                        e.target.value === ''
                          ? undefined
                          : Math.max(0, parseInt(e.target.value, 10) || 0),
                    })
                  }
                  placeholder="e.g. 3"
                  className="admin-input"
                />
                {errors.yearsOfExperience && (
                  <p className="text-xs text-red-400 mt-1">
                    {errors.yearsOfExperience}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label className="admin-label">
                Cricket Achievements (Optional)
              </label>
              <textarea
                rows={3}
                value={formData.achievements ?? ''}
                onChange={e => updateForm({ achievements: e.target.value })}
                placeholder="Tournaments played, awards, best performances..."
                className="admin-input resize-none"
              />
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-xl font-extrabold text-white">
                Kit &amp; Additional Info
              </h2>
              <p className="text-sm text-mcl-silver-400 mt-1">
                Provide your preferred shirt number and uniform size for league kit.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="admin-label">Shirt Number *</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={formData.shirtNumber ?? ''}
                  onChange={e =>
                    updateForm({
                      shirtNumber: e.target.value.replace(/[^\d]/g, '').slice(0, 3),
                    })
                  }
                  placeholder="e.g. 7"
                  className="admin-input"
                />
                {errors.shirtNumber && (
                  <p className="text-xs text-red-400 mt-1">
                    {errors.shirtNumber}
                  </p>
                )}
              </div>

              <div>
                <label className="admin-label">Current Club (Optional)</label>
                <input
                  type="text"
                  value={formData.currentClub ?? ''}
                  onChange={e => updateForm({ currentClub: e.target.value })}
                  placeholder="Enter your current club"
                  className="admin-input"
                />
              </div>
            </div>

            <div>
              <label className="admin-label">
                Uniform Size (Shirt &amp; Trouser) *
              </label>
              <p className="text-xs text-mcl-silver-400 mb-2.5">
                Select the size that best fits you for both shirt and trousers.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {KIT_SIZES.map(size => {
                  const selected = formData.kitSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={() => updateForm({ kitSize: size as KitSize })}
                      className={`py-3 px-3 rounded-xl border text-sm font-bold transition flex items-center justify-between ${
                        selected
                          ? 'bg-mcl-lime-500/15 border-mcl-lime-500 text-mcl-lime-400'
                          : 'bg-mcl-forest-900 border-mcl-forest-600 text-mcl-silver-100 hover:border-mcl-lime-500/50'
                      }`}>
                      <span>{KIT_SIZE_LABELS[size]}</span>
                      <span className="text-xs opacity-75">{size}</span>
                    </button>
                  );
                })}
              </div>
              {errors.kitSize && (
                <p className="text-xs text-red-400 mt-1">{errors.kitSize}</p>
              )}
            </div>

            <div>
              <label className="admin-label">
                Player Description (Optional)
              </label>
              <textarea
                rows={4}
                value={formData.description ?? ''}
                onChange={e => updateForm({ description: e.target.value })}
                placeholder="Tell franchises briefly about your playing style..."
                className="admin-input resize-none"
              />
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-xl font-extrabold text-white">
                Confirm Registration
              </h2>
              <p className="text-sm text-mcl-silver-400 mt-1">
                Review your information carefully before submitting.
              </p>
            </div>

            <div className="rounded-2xl bg-mcl-forest-900 border border-mcl-forest-600 p-5 sm:p-6">
              {imagePreview && (
                <img
                  src={imagePreview}
                  alt={formData.fullName ?? 'Player photo'}
                  className="w-24 h-24 rounded-full object-cover mx-auto mb-3 border-2 border-mcl-gold-500"
                />
              )}
              <h3 className="text-xl font-extrabold text-white text-center mb-4">
                {formData.fullName}
              </h3>

              <div className="divide-y divide-mcl-forest-700/60">
                <ReviewRow label="Father's Name" value={formData.fatherName} />
                <ReviewRow label="Phone" value={formData.phone} />
                <ReviewRow label="Email" value={formData.email} />
                <ReviewRow label="CNIC" value={formData.cnic} />
                <ReviewRow label="Date of Birth" value={formData.dateOfBirth} />
                <ReviewRow label="Age" value={formData.age} />
                <ReviewRow label="City" value={formData.city} />
                <ReviewRow label="Address" value={formData.address} />
                <ReviewRow label="Playing Role" value={formData.role} />
                <ReviewRow label="Batting Style" value={formData.battingStyle} />
                <ReviewRow label="Bowling Style" value={formData.bowlingStyle} />
                <ReviewRow
                  label="Experience"
                  value={
                    formData.yearsOfExperience !== undefined
                      ? `${formData.yearsOfExperience} Years`
                      : undefined
                  }
                />
                <ReviewRow label="Achievements" value={formData.achievements} />
                <ReviewRow label="Shirt Number" value={formData.shirtNumber} />
                <ReviewRow
                  label="Uniform Size"
                  value={
                    formData.kitSize ? getKitSizeLabel(formData.kitSize) : undefined
                  }
                />
                <ReviewRow label="Current Club" value={formData.currentClub} />
                <ReviewRow label="Description" value={formData.description} />
              </div>
            </div>

            <label
              className={`flex items-center gap-3 p-4 rounded-xl border cursor-pointer transition ${
                confirmed
                  ? 'bg-mcl-lime-500/12 border-mcl-lime-500'
                  : 'bg-mcl-forest-900 border-mcl-forest-600 hover:border-mcl-lime-500/50'
              }`}>
              <input
                type="checkbox"
                checked={confirmed}
                onChange={e => {
                  setConfirmed(e.target.checked);
                  if (e.target.checked) {
                    setErrors(prev => {
                      const next = { ...prev };
                      delete next.confirm;
                      return next;
                    });
                  }
                }}
                className="w-5 h-5 accent-mcl-lime-500 rounded"
              />
              <span className="text-sm font-semibold text-mcl-silver-100">
                I confirm that the information provided is correct.
              </span>
            </label>
            {errors.confirm && (
              <p className="text-xs text-red-400 font-semibold">{errors.confirm}</p>
            )}
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-4 border-t border-mcl-forest-600">
          {step > 1 ? (
            <button
              type="button"
              onClick={handleBack}
              disabled={loading}
              className="flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-mcl-forest-600 text-mcl-silver-100 font-bold hover:border-mcl-lime-500 transition disabled:opacity-50">
              <ChevronLeft size={18} />
              Back
            </button>
          ) : (
            <div />
          )}

          <button
            type="button"
            onClick={handleNext}
            disabled={loading || (step === 4 && registrationClosed)}
            className="flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-mcl-lime-500 hover:bg-mcl-lime-400 text-mcl-forest-950 font-extrabold transition disabled:opacity-50 shadow-lg shadow-mcl-lime-500/20">
            {loading ? (
              statusMessage || 'Please wait...'
            ) : step === 4 ? (
              'Submit Registration'
            ) : (
              <>
                Continue
                <ChevronRight size={18} />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
