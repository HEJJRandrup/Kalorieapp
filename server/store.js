import { round1, sumNutrition } from '../shared/nutrition.js';

function optionalNumber(value) {
  return value == null ? null : Number(value);
}

function toProfile(row) {
  return {
    id: Number(row.id),
    name: row.name,
    dailyCalorieGoal: Number(row.daily_calorie_goal),
    sex: row.sex ?? null,
    heightCm: optionalNumber(row.height_cm),
    ageYears: optionalNumber(row.age_years),
    weeklyLossKg: optionalNumber(row.weekly_loss_kg),
    latestWeightKg: optionalNumber(row.latest_weight_kg),
  };
}

function toIngredient(row) {
  return {
    id: Number(row.id),
    name: row.name,
    kcalPer100g: Number(row.kcal_per_100g),
    proteinPer100g: Number(row.protein_per_100g),
    carbsPer100g: Number(row.carbs_per_100g),
    fatPer100g: Number(row.fat_per_100g),
  };
}

function toWeight(row) {
  return {
    id: Number(row.id),
    profileId: Number(row.profile_id),
    date: row.weighed_on,
    weightKg: Number(row.weight_kg),
  };
}

const PROFILE_COLUMNS = `
  p.id, p.name, p.daily_calorie_goal, p.sex, p.height_cm, p.age_years, p.weekly_loss_kg,
  (
    select w.weight_kg
    from weight_entries w
    where w.profile_id = p.id
    order by w.weighed_on desc, w.id desc
    limit 1
  ) as latest_weight_kg
`;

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
      const rows = await db.query(`select ${PROFILE_COLUMNS} from profiles p order by p.id`);
      return rows.map(toProfile);
    },

    async getProfile(id) {
      const [row] = await db.query(`select ${PROFILE_COLUMNS} from profiles p where p.id = $1`, [id]);
      return row ? toProfile(row) : null;
    },

    async createProfile({ name, dailyCalorieGoal }) {
      const [inserted] = await db.query(
        'insert into profiles (name, daily_calorie_goal) values ($1, $2) returning id',
        [name, dailyCalorieGoal],
      );
      return this.getProfile(Number(inserted.id));
    },

    async updateProfile(id, { name, dailyCalorieGoal, sex, heightCm, ageYears, weeklyLossKg }) {
      const [updated] = await db.query(
        `update profiles
           set name = coalesce($2, name),
               daily_calorie_goal = coalesce($3, daily_calorie_goal),
               sex = case when $4::boolean then $5 else sex end,
               height_cm = case when $6::boolean then $7 else height_cm end,
               age_years = case when $8::boolean then $9 else age_years end,
               weekly_loss_kg = case when $10::boolean then $11 else weekly_loss_kg end
         where id = $1
         returning id`,
        [
          id,
          name ?? null,
          dailyCalorieGoal ?? null,
          sex !== undefined,
          sex ?? null,
          heightCm !== undefined,
          heightCm ?? null,
          ageYears !== undefined,
          ageYears ?? null,
          weeklyLossKg !== undefined,
          weeklyLossKg ?? null,
        ],
      );
      return updated ? this.getProfile(Number(updated.id)) : null;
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

    async listIngredients() {
      const rows = await db.query(
        `select id, name, kcal_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g
           from custom_ingredients
          order by lower(name), id`,
      );
      return rows.map(toIngredient);
    },

    async saveIngredient({ name, kcalPer100g, proteinPer100g, carbsPer100g, fatPer100g }) {
      const [row] = await db.query(
        `insert into custom_ingredients
           (name, kcal_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g)
         values ($1, $2, $3, $4, $5)
         on conflict ((lower(name))) do update set
           name = excluded.name,
           kcal_per_100g = excluded.kcal_per_100g,
           protein_per_100g = excluded.protein_per_100g,
           carbs_per_100g = excluded.carbs_per_100g,
           fat_per_100g = excluded.fat_per_100g
         returning id, name, kcal_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g`,
        [name, kcalPer100g, proteinPer100g, carbsPer100g, fatPer100g],
      );
      return toIngredient(row);
    },

    async listWeights(profileId) {
      const rows = await db.query(
        `select id, profile_id, to_char(weighed_on, 'YYYY-MM-DD') as weighed_on, weight_kg
           from weight_entries
          where profile_id = $1
          order by weighed_on desc, id desc`,
        [profileId],
      );
      return rows.map(toWeight);
    },

    async saveWeight(profileId, { date, weightKg }) {
      const [row] = await db.query(
        `insert into weight_entries (profile_id, weighed_on, weight_kg)
         values ($1, $2, $3)
         on conflict (profile_id, weighed_on) do update set weight_kg = excluded.weight_kg
         returning id, profile_id, to_char(weighed_on, 'YYYY-MM-DD') as weighed_on, weight_kg`,
        [profileId, date, weightKg],
      );
      return toWeight(row);
    },
  };
}
