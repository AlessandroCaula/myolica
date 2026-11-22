/** Whether `text` contains every word of `query`, in any order and case ("price el" matches "Electricity prices"). */
export function matchesQuery(text: string, query: string): boolean {
  const lower = text.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .every((word) => lower.includes(word));
}
