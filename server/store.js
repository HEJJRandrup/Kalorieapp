import { round1, sumNutrition } from '../shared/nutrition.js';

function toProfile(row) {
  return {
    id: Number(row.id),
    name: row.name,
    dailyCalorieGoal: Number(row.daily_calorie_goal),
  };
}

function toItem(row) {
  return {
    id: Number(row.id),
    name: row.name,
    grams: Number(row.grams),
    kcalPer100g: Number(row.kcal_per_100g),
    proteinPer100g: Number(row.protein_per_100g),
    carbsPer100g: Number(row.carbs_per_100g),
    fatPer100g: Number(row.fat_per_100g),
    ...(row.maengde_label ? { maengdeLabel: row.maengde_label } : {}),
  };
}

function rounded(totals) {
  return {
    kcal: Math.round(totals.kcal),
    protein: round1(totals.protein),
    carbs: round1(totals.carbs),
    fat: round1(totals.fat),
  };
}

const MEAL_COLUMNS = `id, profile_id, name, to_char(eaten_on, 'YYYY-MM-DD') as eaten_on, created_at`;

async function hydrateMeals(db, rows) {
  if (rows.length === 0) return [];
  const ids = rows.map((row) => Number(row.id));
  const itemRows = await db.query(
    `select * from meal_items where meal_id = any($1::bigint[]) order by meal_id, position`,
    [ids],
  );
  const byMeal = new Map(ids.map((id) => [id, []]));
  for (const row of itemRows) byMeal.get(Number(row.meal_id)).push(toItem(row));
  return rows.map((row) => {
    const items = byMeal.get(Number(row.id));
    return {
      id: Number(row.id),
      profileId: Number(row.profile_id),
      name: row.name,
      date: row.eaten_on,
      createdAt: new Date(row.created_at).toISOString(),
      items,
      totals: rounded(sumNutrition(items)),
    };
  });
}

async function insertItems(tx, mealId, items) {
  const params = [];
  const values = items.map((item, index) => {
    const base = params.length;
    params.push(
      mealId,
      index,
      item.name,
      item.grams,
      item.kcalPer100g,
      item.proteinPer100g,
      item.carbsPer100g,
      item.fatPer100g,
      item.maengdeLabel ?? null,
    );
    return `(${Array.from({ length: 9 }, (_, i) => `$${base + i + 1}`).join(', ')})`;
  });
  await tx.query(
    `insert into meal_items
      (meal_id, position, name, grams, kcal_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g, maengde_label)
     values ${values.join(', ')}`,
    params,
  );
}

export function createStore(db) {
  return {
    async listProfiles() {
      const rows = await db.query('select * from profiles order by id');
      return rows.map(toProfile);
    },

    async getProfile(id) {
      const [row] = await db.query('select * from profiles where id = $1', [id]);
      return row ? toProfile(row) : null;
    },

    async createProfile({ name, dailyCalorieGoal }) {
      const [row] = await db.query(
        'insert into profiles (name, daily_calorie_goal) values ($1, $2) returning *',
        [name, dailyCalorieGoal],
      );
      return toProfile(row);
    },

    async updateProfile(id, { name, dailyCalorieGoal }) {
      const [row] = await db.query(
        `update profiles
           set name = coalesce($2, name),
               daily_calorie_goal = coalesce($3, daily_calorie_goal)
         where id = $1
         returning *`,
        [id, name ?? null, dailyCalorieGoal ?? null],
      );
      return row ? toProfile(row) : null;
    },

    async deleteProfile(id) {
      const rows = await db.query('delete from profiles where id = $1 returning id', [id]);
      return rows.length > 0;
    },

    async listMeals(profileId, date) {
      const rows = await db.query(
        `select ${MEAL_COLUMNS} from meals
          where profile_id = $1 and eaten_on = $2
          order by created_at, id`,
        [profileId, date],
      );
      return hydrateMeals(db, rows);
    },

    async getMeal(profileId, mealId) {
      const rows = await db.query(`select ${MEAL_COLUMNS} from meals where id = $1 and profile_id = $2`, [
        mealId,
        profileId,
      ]);
      const [meal] = await hydrateMeals(db, rows);
      return meal ?? null;
    },

    async createMeal(profileId, { name, date, items }) {
      return db.transaction(async (tx) => {
        const [row] = await tx.query(
          `insert into meals (profile_id, name, eaten_on) values ($1, $2, $3) returning ${MEAL_COLUMNS}`,
          [profileId, name, date],
        );
        await insertItems(tx, Number(row.id), items);
        const [meal] = await hydrateMeals(tx, [row]);
        return meal;
      });
    },

    async updateMeal(profileId, mealId, { name, date, items }) {
      return db.transaction(async (tx) => {
        const [row] = await tx.query(
          `update meals set name = $3, eaten_on = $4, updated_at = now()
            where id = $1 and profile_id = $2
            returning ${MEAL_COLUMNS}`,
          [mealId, profileId, name, date],
        );
        if (!row) return null;
        await tx.query('delete from meal_items where meal_id = $1', [mealId]);
        await insertItems(tx, mealId, items);
        const [meal] = await hydrateMeals(tx, [row]);
        return meal;
      });
    },

    async deleteMeal(profileId, mealId) {
      const rows = await db.query('delete from meals where id = $1 and profile_id = $2 returning id', [
        mealId,
        profileId,
      ]);
      return rows.length > 0;
    },
  };
}
