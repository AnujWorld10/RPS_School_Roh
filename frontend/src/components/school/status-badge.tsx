import { Badge } from '@/components/ui/badge'

export function StatusBadge({ status }: { status: string }) {
  const normalizedStatus = status.toLowerCase()
  const tone = ['active', 'approved', 'ready', 'published', 'locked', 'interview_pass', 'admission_success'].includes(normalizedStatus)
    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
    : ['rejected', 'inactive', 'resigned', 'not_ready', 'interview_fail', 'failed', 'cancelled'].includes(normalizedStatus)
      ? 'border-rose-200 bg-rose-50 text-rose-800'
      : ['pending', 'submitted', 'document_pending', 'document_verification', 'under_review', 'scheduled', 'interview_scheduled', 'pending_review'].includes(normalizedStatus)
        ? 'border-amber-200 bg-amber-50 text-amber-900'
        : 'border-slate-200 bg-slate-50 text-slate-700'

  return (
    <Badge className={tone} variant="outline">
      {normalizedStatus.replaceAll('_', ' ')}
    </Badge>
  )
}
