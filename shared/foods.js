// Approximate nutrition values per 100 g for common foods.
// [name, kcal, protein, carbs, fat, defaultGrams]
const rows = [
  ['Havregryn', 370, 13, 59, 7, 50],
  ['Rugbrød', 210, 6, 38, 2, 45],
  ['Franskbrød', 265, 9, 49, 3, 40],
  ['Fuldkornsbrød', 245, 10, 41, 4, 40],
  ['Smør', 740, 0.7, 0.6, 82, 10],
  ['Ost, skæreost', 330, 26, 0, 25, 20],
  ['Æg, kogt', 155, 13, 1.1, 11, 55],
  ['Æg, stegt', 195, 14, 0.8, 15, 55],
  ['Skyr', 63, 11, 4, 0.2, 150],
  ['Yoghurt, naturel', 70, 4, 5, 3.5, 150],
  ['Letmælk', 47, 3.5, 4.8, 1.5, 200],
  ['Havredrik', 45, 1, 7, 1.5, 200],
  ['Banan', 89, 1.1, 23, 0.3, 120],
  ['Æble', 52, 0.3, 14, 0.2, 150],
  ['Appelsin', 47, 0.9, 12, 0.1, 150],
  ['Blåbær', 57, 0.7, 14, 0.3, 50],
  ['Jordbær', 32, 0.7, 8, 0.3, 80],
  ['Kyllingebryst, stegt', 165, 31, 0, 3.6, 150],
  ['Hakket oksekød, stegt', 250, 26, 0, 15, 125],
  ['Svinekød, stegt', 210, 27, 0, 11, 125],
  ['Frikadelle', 240, 15, 8, 16, 60],
  ['Leverpostej', 250, 11, 6, 20, 30],
  ['Skinke', 110, 20, 1, 3, 20],
  ['Bacon, stegt', 540, 37, 1.4, 42, 20],
  ['Laks, stegt', 206, 22, 0, 12, 125],
  ['Torsk, stegt', 105, 23, 0, 0.9, 125],
  ['Makrel i tomat', 190, 12, 5, 13, 50],
  ['Tun i vand', 116, 26, 0, 1, 80],
  ['Rejer', 99, 24, 0.2, 0.3, 80],
  ['Tofu', 120, 13, 2, 7, 100],
  ['Kartofler, kogte', 87, 1.9, 20, 0.1, 200],
  ['Pommes frites', 310, 3.4, 41, 15, 150],
  ['Ris, kogte', 130, 2.7, 28, 0.3, 180],
  ['Pasta, kogt', 158, 5.8, 31, 0.9, 200],
  ['Nudler, kogte', 138, 4.5, 25, 2, 180],
  ['Linser, kogte', 116, 9, 20, 0.4, 100],
  ['Kikærter, kogte', 164, 9, 27, 2.6, 100],
  ['Tomat', 18, 0.9, 3.9, 0.2, 80],
  ['Agurk', 15, 0.7, 3.6, 0.1, 80],
  ['Gulerod', 41, 0.9, 10, 0.2, 80],
  ['Broccoli', 34, 2.8, 7, 0.4, 100],
  ['Salat, grøn', 15, 1.4, 2.9, 0.2, 50],
  ['Peberfrugt', 31, 1, 6, 0.3, 80],
  ['Løg', 40, 1.1, 9, 0.1, 40],
  ['Avocado', 160, 2, 9, 15, 70],
  ['Olivenolie', 884, 0, 0, 100, 10],
  ['Mayonnaise', 680, 1, 1, 75, 15],
  ['Remoulade', 380, 1, 12, 36, 15],
  ['Ketchup', 100, 1, 25, 0.1, 15],
  ['Tomatsauce', 50, 1.5, 8, 1.5, 100],
  ['Brun sovs', 80, 1.5, 7, 5, 80],
  ['Hummus', 250, 8, 14, 18, 40],
  ['Peanutbutter', 590, 25, 20, 50, 15],
  ['Mandler', 580, 21, 22, 50, 25],
  ['Mørk chokolade', 550, 6, 46, 35, 20],
  ['Mælkechokolade', 535, 7.5, 59, 30, 20],
  ['Wienerbrød', 420, 6, 48, 23, 80],
  ['Kage', 380, 5, 52, 17, 80],
  ['Is', 207, 3.5, 24, 11, 100],
  ['Chips', 536, 7, 53, 35, 30],
  ['Pizza', 266, 11, 33, 10, 250],
  ['Burger', 250, 13, 25, 11, 220],
  ['Honning', 304, 0.3, 82, 0, 15],
  ['Marmelade', 250, 0.4, 60, 0.1, 15],
  ['Sukker', 400, 0, 100, 0, 5],
  ['Appelsinjuice', 45, 0.7, 10, 0.2, 200],
  ['Sodavand', 42, 0, 10.6, 0, 330],
  ['Øl', 43, 0.5, 3.6, 0, 330],
  ['Rødvin', 85, 0.1, 2.6, 0, 150],
  ['Kaffe med mælk', 20, 1.2, 1.8, 0.8, 250],
];

export const FOODS = rows.map(([name, kcalPer100g, proteinPer100g, carbsPer100g, fatPer100g, defaultGrams]) => ({
  name,
  kcalPer100g,
  proteinPer100g,
  carbsPer100g,
  fatPer100g,
  defaultGrams,
}));

export function searchFoods(query, limit = 8) {
  const q = query.trim().toLocaleLowerCase('da');
  if (!q) return FOODS.slice(0, limit);
  return FOODS.filter((food) => food.name.toLocaleLowerCase('da').includes(q))
    .sort((a, b) => {
      const ai = a.name.toLocaleLowerCase('da').indexOf(q);
      const bi = b.name.toLocaleLowerCase('da').indexOf(q);
      return ai - bi;
    })
    .slice(0, limit);
}
