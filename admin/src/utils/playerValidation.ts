import { ALLOWED_IMAGE_TYPES, KIT_SIZE_LABELS, MAX_IMAGE_SIZE_MB } from '../constants/player';
import type { KitSize, RegistrationFormData } from '../types';

export const CNIC_REGEX = /^\d{5}-\d{7}-\d{1}$/;

export function formatCNIC(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 13);
  if (digits.length <= 5) return digits;
  if (digits.length <= 12) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
}

export function validateCNIC(cnic: string): boolean {
  return CNIC_REGEX.test(cnic);
}

export function validatePhone(phone: string): boolean {
  const cleaned = phone.replace(/\D/g, '');
  return cleaned.length === 11 && /^03\d{9}$/.test(cleaned);
}

export function formatPhone(phone: string): string {
  return phone.replace(/\D/g, '').slice(0, 11);
}

export function calculateAge(dateOfBirth: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return 0;
  const [y, m, d] = dateOfBirth.split('-').map(Number);
  const dob = new Date(y, m - 1, d);
  if (Number.isNaN(dob.getTime())) return 0;
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
    age--;
  }
  return age;
}

export const MIN_PLAYER_AGE = 13;

export function isEligibleAge(age: number | undefined): boolean {
  return typeof age === 'number' && age > 12;
}

export function maxEligibleDobString(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() - MIN_PLAYER_AGE);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getKitSizeLabel(size?: KitSize | string | null): string {
  if (size && size in KIT_SIZE_LABELS) {
    return KIT_SIZE_LABELS[size as KitSize];
  }
  return 'Not selected';
}

export function validateImageFile(file: File | null | undefined): {
  valid: boolean;
  error?: string;
} {
  if (!file) {
    return { valid: false, error: 'Please select an image.' };
  }
  if (file.type && !ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return {
      valid: false,
      error: 'Please upload a JPEG, PNG, or WebP image.',
    };
  }
  if (file.size > MAX_IMAGE_SIZE_MB * 1024 * 1024) {
    return {
      valid: false,
      error: `Image must be smaller than ${MAX_IMAGE_SIZE_MB}MB.`,
    };
  }
  return { valid: true };
}

export function validatePersonalInfo(
  data: Partial<RegistrationFormData>,
  hasProfileImage: boolean,
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!hasProfileImage) errors.profileImage = 'Profile photo is required.';
  if (!data.fullName?.trim()) errors.fullName = 'Full name is required.';
  if (!data.fatherName?.trim()) errors.fatherName = "Father's name is required.";
  if (!data.phone || !validatePhone(data.phone)) {
    errors.phone = 'Phone number must be exactly 11 digits (03XXXXXXXXX).';
  }
  if (!data.email?.trim() || !data.email.includes('@')) {
    errors.email = 'Valid email is required.';
  }
  if (!data.cnic || !validateCNIC(data.cnic)) {
    errors.cnic = 'CNIC must be in format XXXXX-XXXXXXX-X.';
  }
  if (!data.dateOfBirth || !/^\d{4}-\d{2}-\d{2}$/.test(data.dateOfBirth)) {
    errors.dateOfBirth = 'Please select your date of birth.';
  } else if (!isEligibleAge(data.age)) {
    errors.age = 'Player must be older than 12 years to register.';
  }
  if (!data.city) errors.city = 'City is required.';
  if (!data.address?.trim()) errors.address = 'Address is required.';
  return errors;
}

export function validateCricketInfo(
  data: Partial<RegistrationFormData>,
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!data.role) errors.role = 'Playing role is required.';
  if (!data.battingStyle) errors.battingStyle = 'Batting style is required.';
  if (!data.bowlingStyle) errors.bowlingStyle = 'Bowling style is required.';
  if (
    data.yearsOfExperience === undefined ||
    Number.isNaN(data.yearsOfExperience) ||
    data.yearsOfExperience < 0
  ) {
    errors.yearsOfExperience = 'Enter valid years of experience.';
  }
  return errors;
}

export function validateAdditionalInfo(
  data: Partial<RegistrationFormData>,
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!data.shirtNumber?.trim()) {
    errors.shirtNumber = 'Shirt number is required.';
  }
  if (!data.kitSize) {
    errors.kitSize = 'Please select your uniform size.';
  }
  return errors;
}
