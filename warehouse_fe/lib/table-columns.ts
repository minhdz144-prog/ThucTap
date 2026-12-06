/** Show frequent fields first; retain every original field in the row detail. */
export function visibleTableColumns<
  T extends { id: string; header: string; detailOnly?: boolean; priority?: number },
>(columns: T[], limit = 5): T[] {
  const actions = columns.filter(
    (column) => /^(actions?|operations?)$/i.test(column.id) || column.header === 'Thao tác'
  );
  const chosen = columns
    .filter((column) => !column.detailOnly && !actions.includes(column))
    .map((column, index) => ({ column, index }))
    .sort((a, b) => (b.column.priority ?? 0) - (a.column.priority ?? 0) || a.index - b.index)
    .slice(0, Math.max(1, limit - actions.length))
    .map(({ column }) => column);
  return columns.filter((column) => chosen.includes(column) || actions.includes(column));
}
