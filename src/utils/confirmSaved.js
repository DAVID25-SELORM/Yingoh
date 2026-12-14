// An update or delete that the database rules block returns no error and no rows,
// so a save only counts when a row comes back.
export async function confirmSaved(query, columns) {
  const { data, error } = await query.select(columns);
  if (error) return { error: `Not saved: ${error.message}` };
  return data?.length ? { row: data[0] } : { error: 'Not saved. You may not have permission to make this change.' };
}
