/**
 * Read every row of a PostgREST query page by page. The API caps one
 * response (1,000 rows on Supabase by default), and a lesson can be larger.
 * Reading stops at an empty page, or once `expected` rows are in, so it also
 * works when a project lowers the cap.
 */
export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  expected?: number,
  pageSize = 1000,
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + pageSize - 1);
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) return rows;
    rows.push(...data);
    if (expected !== undefined && rows.length >= expected) return rows;
  }
}
