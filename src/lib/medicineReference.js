import { existsSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const referencePageSize = 24;

export function readMedicineReference({ market, search, photos, page }) {
  const location = path.resolve(process.cwd(), 'data/medicine-reference.db');
  if (!existsSync(location)) return null;
  const db = new DatabaseSync(location, { readOnly: true });
  try {
    const clauses = [];
    const params = [];
    if (market) {
      clauses.push('p.market = ?');
      params.push(market);
    }
    if (photos) clauses.push('i.code IS NOT NULL');
    for (const word of search.toLowerCase().split(/\s+/).filter(Boolean)) {
      clauses.push('instr(p.search_text, ?) > 0');
      params.push(word);
    }
    const from = 'FROM reference_products p LEFT JOIN reference_images i ON i.code = p.code';
    const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : '';
    const total = db.prepare(`SELECT count(*) AS total ${from}${where}`).get(...params).total;
    const pages = Math.max(1, Math.ceil(total / referencePageSize));
    const currentPage = Math.min(page, pages);
    const records = db.prepare(`
      SELECT p.code, p.market, p.name, p.generic_name, p.labeler, p.form, p.strength, p.kind,
             i.package_code, i.package_description, i.image_path, i.set_id
      ${from}${where}
      ORDER BY i.code IS NULL, p.name COLLATE NOCASE, p.code
      LIMIT ? OFFSET ?
    `).all(...params, referencePageSize, (currentPage - 1) * referencePageSize);
    const sources = db.prepare(`
      SELECT s.market, s.snapshot_date, count(p.code) AS entries, count(i.code) AS images
      FROM reference_sources s
      JOIN reference_products p ON p.market = s.market
      LEFT JOIN reference_images i ON p.code = i.code
      GROUP BY s.market, s.snapshot_date
      ORDER BY s.market
    `).all();
    return { total, pages, currentPage, records, sources };
  } finally {
    db.close();
  }
}
