import { Category } from '../models.js';

export const DEFAULT_CATEGORIES = ['Sachets e-commerce', 'Sacs', 'Boîtes & cartons', 'Protection & scotch', 'Carterie'];

export async function seedCategories() {
  if (await Category.exists({})) return;
  await Category.insertMany(DEFAULT_CATEGORIES.map((name, position) => ({ name, position })));
}
