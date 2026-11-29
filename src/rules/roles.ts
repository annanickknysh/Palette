/** Что это за предмет: подсказка роли по названию карточки. */
import type { ItemType, Role } from "../model/types.js";

/** Порядок важен: «подушка на диване» — подушка, «полка» — не «пол». */
const WORDS: Array<[RegExp, Role]> = [
  [/подушк/, "pillow"],
  [/плед|покрывал/, "throw"],
  [/ков[её]р|ковр|коврик/, "rug"],
  [/ваз/, "vase"],
  [/картин|постер|панно/, "picture"],
  [/торшер|ламп|светильник|абажур|люстр/, "lamp"],
  [/полк|полок|полоч/, "shelf"],
  [/шкаф|комод|стеллаж|фасад|буфет/, "wardrobe"],
  [/штор|занавес|тюль|гардин/, "textile"],
  [/диван|кресл|стул|пуф/, "furniture"],
  [/потол/, "ceiling"],
  [/(^|[^а-яё])пол($|[^а-яё]|[ау]($|[^а-яё]))|ламинат|паркет/, "floor"],
  [/стен|обои|обоев/, "walls"],
];

export function guessRole(title: string, itemType: ItemType): Role {
  const text = title.toLowerCase();
  const found = WORDS.find(([pattern]) => pattern.test(text));
  if (found) return found[1];
  return itemType === "decor" ? "accent" : itemType;
}
