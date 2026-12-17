import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from './client';

const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;

export async function uploadImage(
  file: File,
  path: string
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('El archivo debe ser una imagen.');
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    throw new Error('La imagen no puede superar los 10 MB.');
  }

  const imageRef = ref(storage, path);
  await uploadBytes(imageRef, file, { contentType: file.type });
  return getDownloadURL(imageRef);
}

export async function removeStoredImage(path: string): Promise<void> {
  await deleteObject(ref(storage, path));
}
