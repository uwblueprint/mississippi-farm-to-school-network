// Phone photos are often 4000px and several MB, but farm photos are shown at most
// ~800 CSS px wide (the detail panel). Each photo is re-encoded in the browser
// before upload, which also drops its metadata (camera details, GPS location).

/** Long edge of the uploaded copy: sharp on a 2x screen at the largest size it's shown. */
const MAX_EDGE = 1600;
const QUALITY = 0.82;

/** Long edge of the small copy shown on farm list cards (shown at ~100 CSS px, so 2x+). */
export const THUMBNAIL_EDGE = 400;
const THUMBNAIL_QUALITY = 0.75;

type Size = { width: number; height: number };

export type ResizedPhoto = {
	file: File;
	dimensions: Size;
};

/**
 * Downsizes a prepared JPG/PNG (see preparePhoto) into a JPEG no larger than
 * `maxEdge` on its long side (MAX_EDGE by default).
 * @throws Error with a user-facing message when the browser can't process the photo.
 */
export async function resizePhoto(
	file: File,
	maxEdge = MAX_EDGE,
	quality = QUALITY
): Promise<ResizedPhoto> {
	const failed = new Error(`“${file.name}” couldn't be processed. Try a different photo.`);
	let bitmap: ImageBitmap;
	try {
		bitmap = await createImageBitmap(file);
	} catch {
		throw failed;
	}

	try {
		const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
		const width = Math.max(1, Math.round(bitmap.width * scale));
		const height = Math.max(1, Math.round(bitmap.height * scale));

		const canvas = document.createElement('canvas');
		canvas.width = width;
		canvas.height = height;
		const context = canvas.getContext('2d');
		if (!context) throw failed;
		// JPEG has no transparency; without a fill, transparent PNG areas turn black.
		context.fillStyle = '#ffffff';
		context.fillRect(0, 0, width, height);
		context.imageSmoothingQuality = 'high';
		context.drawImage(bitmap, 0, 0, width, height);

		const blob = await new Promise<Blob | null>((resolve) =>
			canvas.toBlob(resolve, 'image/jpeg', quality)
		);
		if (!blob) throw failed;

		const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo';
		return {
			file: new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' }),
			dimensions: { width, height }
		};
	} finally {
		bitmap.close();
	}
}

/** The small copy of a prepared photo used by farm list cards. */
export function makeThumbnail(file: File): Promise<ResizedPhoto> {
	return resizePhoto(file, THUMBNAIL_EDGE, THUMBNAIL_QUALITY);
}
