export function matchesSearch(label: string, query: string) {
  const text = label.toLowerCase();
  return query
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .every((word) => text.includes(word));
}
