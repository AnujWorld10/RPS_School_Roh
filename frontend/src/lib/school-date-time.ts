export function formatInterviewDate(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  const weekday = new Intl.DateTimeFormat('en-IN', { weekday: 'long' }).format(date)
  return `${weekday}, ${value}`
}

export function formatInterviewTime(value: string) {
  const match = value.match(/^(\d{1,2}):(\d{2})/)
  if (!match) {
    throw new RangeError('Interview time must use an hour and minute.')
  }
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    throw new RangeError('Interview time is outside the valid clock range.')
  }
  const meridiem = hour < 12 ? 'AM' : 'PM'
  const hour12 = hour % 12 || 12
  return `${hour12}:${String(minute).padStart(2, '0')} ${meridiem}`
}
