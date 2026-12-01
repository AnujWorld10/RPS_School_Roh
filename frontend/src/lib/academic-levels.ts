export function seniorGradeForClassName(name: string) {
  const match = name.match(/(?:^|\D)(11|12)(?:st|nd|rd|th)?(?:\D|$)/i)
  return match ? Number(match[1]) : null
}
