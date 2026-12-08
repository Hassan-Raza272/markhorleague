import { validateImageFile } from '../utils/playerValidation';

const CLOUDINARY = {
  cloudName: import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || 'emrz7wnz',
  uploadPreset: import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || 'f7bush14',
  folder: 'mcl-players',
} as const;

interface CloudinaryUploadResponse {
  secure_url?: string;
  url?: string;
  error?: { message?: string };
}

async function uploadToCloudinary(
  file: File,
  folder: string,
  publicId: string,
): Promise<string> {
  const validation = validateImageFile(file);
  if (!validation.valid) {
    throw new Error(validation.error ?? 'Invalid image file.');
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', CLOUDINARY.uploadPreset);
  formData.append('folder', folder);
  formData.append('public_id', publicId);

  let response: Response;
  try {
    response = await fetch(
      `https://api.cloudinary.com/v1_1/${CLOUDINARY.cloudName}/image/upload`,
      {
        method: 'POST',
        body: formData,
      },
    );
  } catch {
    throw new Error(
      'Could not reach Cloudinary. Please check your internet connection.',
    );
  }

  const data = (await response.json()) as CloudinaryUploadResponse;
  if (!response.ok || data.error) {
    throw new Error(
      data.error?.message ??
        `Image upload failed (${response.status}). Please try again.`,
    );
  }

  const imageUrl = data.secure_url ?? data.url;
  if (!imageUrl) {
    throw new Error('Image upload did not return a URL.');
  }

  return imageUrl;
}

export function uploadProfileImage(userId: string, file: File): Promise<string> {
  return uploadToCloudinary(
    file,
    `${CLOUDINARY.folder}/${userId}`,
    `profile_${Date.now()}`,
  );
}

export function uploadPaymentReceipt(userId: string, file: File): Promise<string> {
  return uploadToCloudinary(
    file,
    `${CLOUDINARY.folder}/${userId}/receipts`,
    `receipt_${Date.now()}`,
  );
}
