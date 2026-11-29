/** Базовые типы приложения «Палитра квартиры». */

export interface Lab {
  L: number;
  a: number;
  b: number;
}

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export interface Lch {
  L: number;
  C: number;
  /** Угол тона в градусах, 0..360. */
  h: number;
}

export type Illuminant = "D65" | "D50" | "unknown";
export type Observer = 2 | 10 | "unknown";

/** Условия, при которых снят замер. Храним как есть, не додумываем. */
export interface MeasurementConditions {
  illuminant: Illuminant;
  observer: Observer;
  device?: string;
  measuredAt: string; // ISO
}

/** Один замер прибора. У карточки их может быть несколько. */
export interface Measurement {
  id: string;
  L: number;
  a: number;
  b: number;
  conditions: MeasurementConditions;
  source: "manual" | "device-import";
  note?: string;
}

export type PaletteSystem = "AnnaN" | "AnnaT" | "AnnaD" | "custom";

/** Цвет из личного справочника. Код — из палитры, подпись — своя. */
export interface PaletteColor {
  id: string;
  system: PaletteSystem;
  /** Версия набора, например «NCS 2050». Для NCS хранить обязательно. */
  edition?: string;
  code: string;
  name?: string;
  lab: Lab;
  hex?: string;
  source?: string;
}

export type ItemType = "walls" | "floor" | "ceiling" | "furniture" | "textile" | "decor";
export type Finish = "matte" | "semi-matte" | "glossy";
export type Material = "paint" | "wood" | "fabric" | "ceramic" | "other";

/** Карточка цвета: два разных поля — название цвета и что измерено. */
export interface ColorCard {
  id: string;
  apartmentId: string;
  /** Может быть пустым: общий цвет квартиры, не привязанный к комнате. */
  roomId?: string;
  title: string; // «Тёплый беж»
  measuredWhat: string; // «стена в гостиной, у окна»
  itemType: ItemType;
  material: Material;
  finish: Finish;
  favorite?: boolean;
  measurements: Measurement[];
  /** Выбранный замер: остальные хранятся как история. */
  primaryMeasurementId?: string;
  photoIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Room {
  id: string;
  apartmentId: string;
  name: string; // «Гостиная»
  photoIds: string[];
}

export interface Apartment {
  id: string;
  name: string; // «Квартира», «Дача»
  address?: string;
  roomIds: string[];
  createdAt: string;
}

export type Role =
  | "walls" | "floor" | "ceiling" | "furniture" | "textile" | "accent"
  | "pillow" | "throw" | "rug" | "picture" | "wardrobe" | "lamp" | "shelf" | "vase";

/** Элемент комнаты: роль, цвет и доля площади в процентах (сумма нормируется к 100). */
export interface RoomElement {
  id: string;
  role: Role;
  cardId?: string;
  paletteColorId?: string;
  share: number;
}

export interface RoomVariant {
  id: string;
  roomId: string;
  name: string; // «Вариант А»
  elements: RoomElement[];
}
