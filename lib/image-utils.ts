/** Shared helpers for the catalogue item image uploader (frontend prototype only). */

export const IMAGE_ACCEPT =
  ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Returns a human readable error, or null when the file can be uploaded. */
export function validateImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return "Unsupported format. Please upload a JPG, JPEG, PNG or WEBP image.";
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return `That image is ${formatFileSize(file.size)}. The maximum upload size is 5 MB.`;
  }
  if (file.size === 0) {
    return "That file is empty. Please choose another image.";
  }
  return null;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Unable to read image"));
    image.src = src;
  });
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Unable to read file"));
    reader.readAsDataURL(file);
  });
}

/**
 * Converts an uploaded file into a preview-ready data URL.
 * Large images are scaled down so the prototype store stays light; the aspect
 * ratio is preserved and small files keep their original quality.
 */
export async function prepareImageFile(
  file: File,
  maxDimension = 1200
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);

  try {
    const image = await loadImageElement(objectUrl);
    const longestSide = Math.max(image.width, image.height);
    const scale = Math.min(1, maxDimension / longestSide);

    if (scale === 1 && file.size <= 450 * 1024) {
      return await readAsDataUrl(file);
    }

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));

    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is not supported");

    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const mimeType = file.type === "image/png" ? "image/png" : "image/jpeg";
    return canvas.toDataURL(mimeType, 0.85);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
