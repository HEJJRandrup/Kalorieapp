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

  // Brød og korn
  ['Sigtebrød', 250, 8, 47, 2.5, 40],
  ['Toastbrød', 260, 8, 48, 3.5, 30],
  ['Surdejsbrød', 245, 8.5, 47, 1.8, 50],
  ['Baguette', 270, 9, 54, 1.5, 50],
  ['Flute', 275, 9, 53, 2.5, 60],
  ['Rundstykke', 280, 9, 52, 4, 50],
  ['Grovbolle', 250, 9, 42, 4, 60],
  ['Pitabrød', 275, 9, 55, 1.2, 60],
  ['Tortilla', 310, 8, 50, 8, 40],
  ['Knækbrød', 350, 10, 68, 3, 20],
  ['Riskiks', 387, 8, 81, 2.8, 10],
  ['Rugkiks', 360, 10, 68, 4, 15],
  ['Croissant', 406, 8, 45, 21, 60],
  ['Kanelsnegl', 380, 6, 48, 18, 70],
  ['Naanbrød', 310, 9, 50, 8, 80],
  ['Wrap', 300, 8, 49, 8, 40],
  ['Pølsebrød', 280, 8, 50, 5, 50],
  ['Burgerbolle', 275, 8, 50, 4.5, 60],
  ['Müsli', 370, 10, 62, 8, 50],
  ['Cornflakes', 378, 7, 84, 0.9, 30],
  ['Havrefras', 380, 9, 70, 6, 40],
  ['Rugflager', 340, 10, 62, 2.5, 40],
  ['Havregrød', 70, 2.5, 12, 1.4, 250],
  ['Risengrød', 95, 3.2, 14, 2.8, 250],

  // Mejeriprodukter
  ['Sødmælk', 64, 3.4, 4.7, 3.5, 200],
  ['Minimælk', 39, 3.6, 4.9, 0.5, 200],
  ['Skummetmælk', 35, 3.5, 5, 0.1, 200],
  ['Kærnemælk', 37, 3.4, 4.3, 0.5, 200],
  ['Piskefløde', 351, 2.1, 2.8, 38, 20],
  ['Madlavningsfløde', 161, 2.8, 3.6, 15, 30],
  ['Creme fraiche 18 %', 181, 2.6, 3.4, 18, 30],
  ['Creme fraiche 9 %', 107, 3.2, 3.8, 9, 30],
  ['Ymer', 54, 4.2, 4.5, 1.5, 150],
  ['A38', 50, 3.6, 4.4, 1.5, 150],
  ['Tykmælk', 50, 3.5, 4.5, 1.5, 150],
  ['Kvark', 67, 12, 3.5, 0.2, 150],
  ['Skyr med frugt', 78, 8.5, 10, 0.2, 150],
  ['Yoghurt med frugt', 92, 3.6, 14, 2.2, 150],
  ['Hytteost', 81, 12, 2.7, 2, 50],
  ['Flødeost', 253, 6, 3.5, 24, 20],
  ['Smøreost', 240, 8, 4, 21, 15],
  ['Feta', 250, 16, 1, 21, 30],
  ['Mozzarella', 254, 18, 1, 20, 50],
  ['Parmesan', 392, 33, 0, 29, 10],
  ['Cheddar', 403, 25, 0.1, 33, 20],
  ['Brie', 334, 18, 0.5, 29, 30],
  ['Havarti', 370, 22, 0, 31, 20],
  ['Rygeost', 128, 18, 2, 5, 30],
  ['Ost, 20+', 245, 30, 0, 14, 20],
  ['Kærgården', 530, 0.4, 0.6, 58, 10],
  ['Kakaomælk', 68, 3.4, 10, 1.5, 250],
  ['Proteinmælk', 49, 8, 4.5, 0.4, 250],

  // Kød
  ['Kyllingelår, stegt', 209, 26, 0, 11, 125],
  ['Hel kylling, stegt', 190, 27, 0, 9, 150],
  ['Kalkunbryst, stegt', 135, 30, 0, 1.2, 125],
  ['Hakket kalkun, stegt', 175, 27, 0, 7, 125],
  ['Hakket svinekød, stegt', 230, 24, 0, 14, 125],
  ['Hakket kalv og flæsk, stegt', 240, 23, 0, 16, 125],
  ['Mørbrad, stegt', 155, 29, 0, 3.8, 125],
  ['Oksebøf, stegt', 217, 28, 0, 12, 150],
  ['Hakkebøf', 245, 20, 5, 16, 100],
  ['Kotelet, stegt', 240, 27, 0, 14, 125],
  ['Flæskesteg', 280, 24, 0, 20, 125],
  ['And, stegt', 280, 23, 0, 21, 125],
  ['Lammekød, stegt', 250, 25, 0, 16, 125],
  ['Lever', 140, 21, 2.5, 4.5, 100],
  ['Medisterpølse', 285, 13, 6, 23, 80],
  ['Grillpølse', 280, 13, 4, 24, 90],
  ['Pølse, kogt', 265, 12, 3, 23, 80],
  ['Kødboller', 220, 16, 6, 14, 80],
  ['Nuggets', 250, 15, 16, 14, 100],

  // Pålæg
  ['Spegepølse', 410, 18, 1, 37, 15],
  ['Salami', 430, 22, 1.2, 37, 15],
  ['Rullepølse', 230, 18, 1.5, 17, 20],
  ['Hamburgerryg', 145, 18, 1, 7.5, 20],
  ['Roastbeef', 130, 28, 0.5, 2.2, 20],
  ['Røget skinke', 115, 21, 1, 3, 20],
  ['Kyllingepålæg', 110, 20, 1, 2.5, 20],
  ['Kalkunpålæg', 98, 18, 1.5, 1.8, 20],
  ['Corned beef', 150, 22, 1, 6, 20],
  ['Sylte', 175, 15, 0.5, 12, 20],
  ['Paté', 280, 12, 4, 24, 20],
  ['Tunsalat', 185, 12, 4, 13, 40],
  ['Kyllingesalat', 175, 11, 5, 12, 40],
  ['Æggesalat', 195, 8, 3, 16, 40],
  ['Italiensk salat', 280, 2, 8, 26, 20],
  ['Makrelsalat', 245, 9, 7, 20, 40],
  ['Nutella', 539, 6.3, 57.5, 30.9, 15],
  ['Pålægschokolade', 540, 5, 58, 32, 15],

  // Fisk og skaldyr
  ['Laks, røget', 180, 22, 0, 10, 50],
  ['Ørred, stegt', 168, 22, 0, 8.5, 125],
  ['Sild, marineret', 195, 10, 12, 12, 40],
  ['Sild, stegt', 205, 18, 4, 13, 80],
  ['Makrel, røget', 305, 20, 0, 25, 50],
  ['Tun i olie', 198, 25, 0, 11, 80],
  ['Sej, stegt', 110, 24, 0, 1.2, 125],
  ['Rødspætte, stegt', 145, 18, 5, 6, 125],
  ['Fiskefilet, paneret', 220, 13, 16, 11, 125],
  ['Fiskefrikadelle', 185, 12, 10, 11, 60],
  ['Fiskepinde', 215, 12, 18, 10, 100],
  ['Rejer i lage', 78, 18, 0.8, 0.4, 50],
  ['Muslinger', 86, 12, 3.7, 2.2, 80],
  ['Kaviar', 250, 24, 4, 15, 10],

  // Grøntsager
  ['Spinat', 23, 2.9, 1.4, 0.4, 50],
  ['Grønkål', 49, 4.3, 4.4, 0.9, 50],
  ['Blomkål', 25, 1.9, 3, 0.3, 100],
  ['Rosenkål', 43, 3.4, 5, 0.3, 80],
  ['Squash', 17, 1.2, 2.2, 0.3, 80],
  ['Aubergine', 25, 1, 3, 0.2, 80],
  ['Champignon', 22, 3.1, 0.4, 0.3, 80],
  ['Asparges', 20, 2.2, 1.8, 0.1, 80],
  ['Grønne bønner', 31, 1.8, 4, 0.2, 80],
  ['Ærter', 81, 5.4, 9, 0.4, 80],
  ['Majs', 86, 3.3, 16, 1.4, 80],
  ['Rødbede', 43, 1.6, 7, 0.1, 80],
  ['Bladselleri', 16, 0.7, 1.4, 0.2, 60],
  ['Pastinak', 75, 1.2, 13, 0.3, 80],
  ['Porre', 31, 1.5, 4, 0.3, 60],
  ['Hvidløg', 149, 6.4, 28, 0.5, 5],
  ['Rødkål', 31, 1.4, 4.5, 0.2, 80],
  ['Hvidkål', 25, 1.3, 3.2, 0.1, 80],
  ['Spidskål', 27, 1.4, 3.5, 0.2, 80],
  ['Icebergsalat', 14, 0.9, 2.1, 0.1, 50],
  ['Rucola', 25, 2.6, 2, 0.7, 30],
  ['Kartoffelmos', 90, 2, 13, 3, 200],
  ['Søde kartofler, kogte', 86, 1.6, 17, 0.1, 150],
  ['Fennikel', 31, 1.2, 4, 0.2, 80],
  ['Radiser', 16, 0.7, 1.8, 0.1, 40],
  ['Forårsløg', 32, 1.8, 4, 0.2, 20],
  ['Ingefær', 80, 1.8, 15, 0.8, 5],
  ['Oliven', 145, 1, 3.8, 15, 20],
  ['Soltørrede tomater', 213, 14, 23, 7, 20],
  ['Blandet salat', 18, 1.3, 2.5, 0.2, 80],

  // Frugt og bær
  ['Pære', 57, 0.4, 12, 0.1, 150],
  ['Druer', 69, 0.7, 16, 0.2, 100],
  ['Kiwi', 61, 1.1, 11, 0.5, 80],
  ['Mango', 60, 0.8, 13, 0.4, 120],
  ['Ananas', 50, 0.5, 11, 0.1, 100],
  ['Vandmelon', 30, 0.6, 6, 0.2, 150],
  ['Melon', 34, 0.8, 6.5, 0.2, 150],
  ['Fersken', 39, 0.9, 8, 0.3, 120],
  ['Nektarin', 44, 1.1, 9, 0.3, 120],
  ['Blommer', 46, 0.7, 9, 0.3, 80],
  ['Hindbær', 52, 1.2, 5, 0.7, 50],
  ['Solbær', 63, 1.4, 8, 0.4, 50],
  ['Klementin', 47, 0.9, 9, 0.2, 80],
  ['Citron', 29, 1.1, 3, 0.3, 20],
  ['Dadler', 282, 2.5, 64, 0.4, 30],
  ['Rosiner', 299, 3.1, 68, 0.5, 30],
  ['Tørrede tranebær', 308, 0.1, 72, 1.4, 25],
  ['Kokos, revet', 660, 6.9, 6, 65, 15],
  ['Granatæble', 83, 1.7, 14, 1.2, 80],
  ['Passionsfrugt', 97, 2.2, 13, 0.7, 40],

  // Bælgfrugter og plantebaseret
  ['Hvide bønner, kogte', 91, 6.4, 14, 0.5, 100],
  ['Kidneybønner, kogte', 100, 7, 15, 0.5, 100],
  ['Edamame', 122, 11, 6, 5, 80],
  ['Tempeh', 193, 19, 8, 11, 100],
  ['Seitan', 140, 25, 6, 1.9, 80],
  ['Falafel', 333, 13, 25, 18, 80],

  // Måltidskomponenter
  ['Fuldkornsris, kogte', 111, 2.6, 20, 0.9, 180],
  ['Jasminris, kogte', 130, 2.4, 28, 0.3, 180],
  ['Quinoa, kogt', 120, 4.4, 18, 1.9, 150],
  ['Bulgur, kogt', 83, 3.1, 16, 0.2, 150],
  ['Couscous, kogt', 112, 3.8, 20, 0.2, 150],
  ['Perlebyg, kogt', 123, 2.3, 22, 0.4, 150],
  ['Fuldkornspasta, kogt', 124, 5.3, 23, 1.1, 200],
  ['Hvedemel', 350, 10, 70, 1.2, 20],
  ['Rapsolie', 884, 0, 0, 100, 10],
  ['Kokosolie', 892, 0, 0, 99, 10],
  ['Pesto', 420, 5, 6, 42, 15],
  ['Dressing', 290, 1, 8, 28, 15],
  ['Bearnaise', 410, 1.5, 3, 44, 20],
  ['Aioli', 680, 1, 2, 74, 15],
  ['Sennep', 90, 5, 6, 5, 10],
  ['Soyasauce', 53, 8, 5, 0, 10],
  ['Kartoffelsalat', 145, 2, 13, 9, 80],
  ['Coleslaw', 150, 1.2, 10, 11, 80],
  ['Æggehvide', 52, 11, 0.7, 0.2, 33],
  ['Æggeblomme', 322, 16, 1, 29, 17],
  ['Pandekager', 220, 6.5, 28, 9, 80],
  ['Omelet', 154, 11, 1, 12, 120],
  ['Æggekage', 165, 10, 3, 12, 150],

  // Færdigretter
  ['Lasagne', 150, 8, 12, 7.5, 300],
  ['Pastaret', 140, 6, 18, 4.5, 300],
  ['Risret', 130, 5.5, 18, 3.5, 300],
  ['Karryret', 140, 8, 9, 7.5, 300],
  ['Gryderet', 120, 9, 7, 6, 300],
  ['Wokret', 115, 7, 13, 4, 300],
  ['Chili con carne', 120, 8, 11, 4.5, 250],
  ['Butter chicken', 155, 11, 7, 9, 250],
  ['Biksemad', 160, 8, 13, 8, 250],
  ['Suppe', 40, 2.5, 4.5, 1.4, 300],
  ['Tomatsuppe', 48, 1.4, 6.5, 1.6, 300],
  ['Forårsruller', 210, 6, 22, 11, 80],
  ['Sushi', 145, 6, 26, 2, 150],
  ['Sandwich', 230, 11, 24, 9, 150],
  ['Toast', 250, 12, 22, 12, 120],
  ['Hotdog', 250, 10, 22, 13, 150],
  ['Shawarma', 185, 13, 14, 8, 250],
  ['Durumrulle', 200, 11, 22, 7.5, 250],
  ['Kebab', 205, 15, 6, 13, 150],
  ['Smørrebrød', 180, 9, 18, 7.5, 90],
  ['Stjerneskud', 175, 11, 14, 8, 150],
  ['Tarteletter', 255, 8, 16, 17, 80],

  // Snacks og sødt
  ['Popcorn', 375, 11, 58, 12, 20],
  ['Blandede nødder', 600, 18, 16, 52, 25],
  ['Cashewnødder', 580, 18, 27, 44, 25],
  ['Valnødder', 654, 15, 7, 65, 25],
  ['Hasselnødder', 628, 15, 7, 61, 25],
  ['Pistacienødder', 560, 20, 17, 45, 25],
  ['Jordnødder', 567, 26, 8, 49, 25],
  ['Solsikkekerner', 584, 21, 12, 51, 20],
  ['Græskarkerner', 559, 30, 5, 49, 20],
  ['Müslibar', 400, 7, 62, 13, 30],
  ['Proteinbar', 370, 30, 32, 12, 50],
  ['Småkager', 480, 6, 65, 22, 20],
  ['Digestive', 478, 7, 64, 21, 20],
  ['Saltkiks', 440, 9, 70, 14, 20],
  ['Saltstænger', 380, 11, 72, 4, 25],
  ['Chokoladebar', 500, 6, 58, 28, 40],
  ['Lakrids', 340, 4, 72, 2.5, 20],
  ['Vingummi', 330, 6.5, 75, 0.2, 25],
  ['Bolcher', 390, 0, 96, 0.2, 20],
  ['Flødeis', 210, 3.5, 24, 11, 80],
  ['Sorbet', 130, 0.4, 31, 0.2, 80],
  ['Sirup', 300, 0, 75, 0, 15],
  ['Farin', 380, 0, 95, 0, 10],

  // Drikkevarer
  ['Vand', 0, 0, 0, 0, 250],
  ['Danskvand', 0, 0, 0, 0, 250],
  ['Kaffe, sort', 2, 0.1, 0, 0, 250],
  ['Te, uden mælk', 1, 0, 0.2, 0, 250],
  ['Kakao', 72, 3.2, 10, 1.8, 250],
  ['Smoothie', 55, 1.2, 11, 0.5, 250],
  ['Energidrik', 45, 0, 11, 0, 250],
  ['Light sodavand', 1, 0, 0.1, 0, 330],
  ['Æblejuice', 46, 0.1, 11, 0.1, 200],
  ['Multivitaminjuice', 45, 0.4, 10, 0.1, 200],
  ['Hvidvin', 82, 0.1, 2.6, 0, 150],
  ['Rosévin', 80, 0.1, 2.5, 0, 150],
  ['Cider', 48, 0, 5, 0, 330],
  ['Mandeldrik', 24, 0.5, 2.4, 1.2, 200],
  ['Sojadrik', 40, 3.3, 1.2, 1.8, 200],
  ['Sportsdrik', 26, 0, 6.4, 0, 330],
  ['Iste', 30, 0, 7.4, 0, 330],
  ['Saftevand', 32, 0, 8, 0, 200],
  ['Proteinshake', 58, 10, 3.5, 0.8, 300],
];

export const FOODS = rows.map(([name, kcalPer100g, proteinPer100g, carbsPer100g, fatPer100g, defaultGrams]) => ({
  name,
  kcalPer100g,
  proteinPer100g,
  carbsPer100g,
  fatPer100g,
  defaultGrams,
}));

export const SUGGESTED_FOOD_LIMIT = 8;
export const SEARCH_FOOD_LIMIT = 16;

const FOOD_INDEX = new Map(FOODS.map((food, index) => [food.name, index]));

export function foldFoodName(text) {
  return String(text ?? '')
    .toLocaleLowerCase('da')
    .replaceAll('æ', 'ae')
    .replaceAll('ø', 'oe')
    .replaceAll('å', 'aa');
}

function queryTokens(query) {
  return foldFoodName(query)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function foodMatches(name, tokens) {
  const haystack = foldFoodName(name);
  return tokens.every((token) => haystack.includes(token));
}

function rankFood(name, query, tokens) {
  const haystack = foldFoodName(name);
  const foldedQuery = foldFoodName(query.trim());
  if (haystack.startsWith(foldedQuery)) return 0;
  const words = haystack.split(/[^a-z0-9]+/).filter(Boolean);
  if (tokens.some((token) => words.some((word) => word.startsWith(token)))) return 1;
  return 2;
}

function catalogIndex(foods) {
  if (foods === FOODS) return FOOD_INDEX;
  return new Map(foods.map((food, index) => [food.name, index]));
}

export function matchingFoods(query, foods = FOODS) {
  const tokens = queryTokens(query);
  if (tokens.length === 0) return [];
  const index = catalogIndex(foods);
  return foods.filter((food) => foodMatches(food.name, tokens)).sort((a, b) => {
    const rankDiff = rankFood(a.name, query, tokens) - rankFood(b.name, query, tokens);
    if (rankDiff) return rankDiff;
    const ai = foldFoodName(a.name).indexOf(tokens[0]);
    const bi = foldFoodName(b.name).indexOf(tokens[0]);
    if (ai !== bi) return ai - bi;
    return (index.get(a.name) ?? 0) - (index.get(b.name) ?? 0);
  });
}

export function searchFoods(query, limit, foods = FOODS) {
  const q = String(query ?? '').trim();
  if (!q) return foods.slice(0, limit ?? SUGGESTED_FOOD_LIMIT);
  return matchingFoods(q, foods).slice(0, limit ?? SEARCH_FOOD_LIMIT);
}
