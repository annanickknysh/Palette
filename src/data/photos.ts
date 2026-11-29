/**
 * Фото карточки. Первое («главное») хранится в старых полях photo и
 * photoOriginal, остальные — в extraPhotos, поэтому прежние карточки и
 * копии читаются без переделки.
 */
export interface Photo {
  src: string;
  /** Исходный снимок, если фото правили пипеткой. */
  original?: string;
}

export interface PhotoFields {
  photo?: string;
  photoOriginal?: string;
  extraPhotos?: Array<{ photo: string; photoOriginal?: string }>;
}

export function getPhotos(card: PhotoFields): Photo[] {
  const stored = [
    ...(card.photo ? [{ photo: card.photo, photoOriginal: card.photoOriginal }] : []),
    ...(card.extraPhotos ?? []),
  ];
  return stored.map((p) => ({ src: p.photo, original: p.photoOriginal }));
}

export function withPhotos<T extends PhotoFields>(card: T, photos: readonly Photo[]): T {
  const [first, ...rest] = photos;
  return {
    ...card,
    photo: first?.src,
    photoOriginal: first?.original,
    extraPhotos: rest.length ? rest.map((p) => ({ photo: p.src, photoOriginal: p.original })) : undefined,
  };
}

export function makeCover(photos: readonly Photo[], index: number): Photo[] {
  const chosen = photos[index];
  return chosen ? [chosen, ...photos.filter((_, i) => i !== index)] : [...photos];
}
