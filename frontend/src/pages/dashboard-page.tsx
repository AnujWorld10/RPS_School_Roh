import { lazy, Suspense } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  ClipboardList,
  FileCheck2,
  GraduationCap,
  School,
  Users,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { SchoolScene } from '@/components/illustrations/school-scene'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/async-state'
import { useAuth } from '@/features/auth/auth-context'
import { admissionsApi, type Admission, type Inquiry } from '@/features/admissions/admissions-api'
import { dashboardApi, type DashboardAdmissionStatus, type DashboardSummary } from '@/features/dashboard/dashboard-api'
import { toApiError } from '@/lib/api/api-error'
import { formatInterviewDate, formatInterviewTime } from '@/lib/school-date-time'

const AdmissionStatusChart = lazy(() => import('@/components/dashboard/admission-status-chart'))
const inquiryListParams = { page: 1, limit: 5, sort_by: 'created_at', sort_order: 'desc' as const }

const admissionStatuses: { status: Admission['status']; label: string }[] = [
  { status: 'draft', label: 'Draft' },
  { status: 'submitted', label: 'Submitted' },
  { status: 'document_pending', label: 'Documents pending' },
  { status: 'document_verification', label: 'Document review' },
  { status: 'approved', label: 'Approved' },
  { status: 'rejected', label: 'Rejected' },
]

type SummaryMetricKey = Exclude<keyof DashboardSummary, 'school_timezone' | 'admissions_by_status' | 'upcoming_interviews'>
type MetricDefinition = {
  key: SummaryMetricKey
  label: string
  permission: string
  href: string | null
  icon: typeof Users
  description?: string
}

function formatCount(count: number) {
  return new Intl.NumberFormat().format(count)
}

function MetricCard({
  metric,
  value,
  isLoading,
  error,
  onRetry,
}: {
  metric: MetricDefinition
  value: number | null | undefined
  isLoading: boolean
  error: unknown
  onRetry: () => void
}) {
  const Icon = metric.icon
  const borderTone = metric.key === 'pending_admission_count'
    ? 'border-t-amber-400'
    : metric.key === 'upcoming_interview_count'
      ? 'border-t-teal-500'
      : 'border-t-primary/70'
  const iconTone = metric.key === 'pending_admission_count'
    ? 'bg-amber-50 text-amber-800'
    : metric.key === 'upcoming_interview_count'
      ? 'bg-teal-50 text-teal-800'
      : 'bg-primary/5 text-primary'

  const card = (
    <Card
      className={`h-full border-t-2 shadow-sm transition-all duration-200 group-hover/metric:-translate-y-0.5 group-hover/metric:shadow-md ${borderTone}`}
      size="sm"
    >
      <CardHeader className="flex-row items-center justify-between space-y-0 pb-1">
        <CardTitle className="text-xs font-medium text-muted-foreground sm:text-sm">{metric.label}</CardTitle>
        <span className={`flex size-9 items-center justify-center rounded-xl ${iconTone}`}>
          <Icon aria-hidden="true" className="size-4" />
        </span>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p aria-live="polite" className="text-sm text-slate-500">Loading…</p>
        ) : error ? (
          <div className="grid gap-2">
            <p className="text-sm text-destructive">Unavailable: {toApiError(error).message}</p>
            <Button className="w-fit" onClick={onRetry} size="sm" variant="outline">Retry</Button>
          </div>
        ) : value === null || value === undefined ? (
          <p className="text-sm text-slate-500">Not provided by the API.</p>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3">
              <p className="text-2xl font-semibold tracking-tight">{formatCount(value)}</p>
              <ArrowRight
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground/60 transition-transform group-hover/metric:translate-x-1"
              />
            </div>
            {metric.description ? <p className="mt-1 text-xs text-slate-500">{metric.description}</p> : null}
          </>
        )}
      </CardContent>
    </Card>
  )

  if (error || !metric.href) return card

  return (
    <Link
      className="group/metric block h-full rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      to={metric.href}
    >
      {card}
    </Link>
  )
}

function RecentInquiries({
  data,
  isLoading,
  error,
  onRetry,
}: {
  data: { items: Inquiry[] } | undefined
  isLoading: boolean
  error: unknown
  onRetry: () => void
}) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <ClipboardList aria-hidden="true" className="size-4 text-teal-800" />
            Recent inquiries
          </CardTitle>
          <p className="mt-1 text-sm text-slate-500">Latest records returned by the inquiry list API.</p>
        </div>
        <Link
          className="inline-flex h-7 items-center justify-center rounded-lg border border-border px-2.5 text-xs font-medium hover:bg-teal-50 hover:text-teal-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          to="/inquiries"
        >
          View inquiries
        </Link>
      </CardHeader>
      <CardContent>
        {isLoading ? <LoadingState label="Loading recent inquiries" /> : null}
        {error ? <ErrorState description={toApiError(error).message} onRetry={onRetry} /> : null}
        {data?.items.length === 0 ? (
          <EmptyState title="No inquiries yet" description="New inquiries will appear here when the API returns them." />
        ) : null}
        {data && data.items.length > 0 ? (
          <ul className="divide-y divide-slate-100">
            {data.items.map((item) => (
              <li className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0" key={item.id}>
                <div>
                  <p className="font-medium">{item.first_name} {item.last_name}</p>
                  <p className="text-xs text-slate-500">{item.inquiry_code} · {new Date(item.created_at).toLocaleDateString()}</p>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium">{item.status}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </CardContent>
    </Card>
  )
}

function UpcomingInterviews({
  data,
  count,
  timezone,
}: {
  data: DashboardSummary['upcoming_interviews']
  count: number
  timezone: string
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarClock aria-hidden="true" className="size-4 text-teal-800" />
          Upcoming interviews
        </CardTitle>
        <p className="text-sm text-slate-500">Next scheduled interviews · school local time ({timezone})</p>
      </CardHeader>
      <CardContent>
        {count === 0 ? (
          <EmptyState title="No upcoming interviews" description="There are no scheduled interviews from the current school-local time onward." />
        ) : data === null ? (
          <p className="text-sm text-slate-500">Interview details are not available with the current permissions.</p>
        ) : data.length === 0 ? (
          <ErrorState description="The API reported upcoming interviews but returned no interview details." />
        ) : (
          <>
            <ul className="divide-y divide-slate-100">
              {data.map((interview) => (
                <li className="grid gap-1 py-3 first:pt-0 last:pb-0" key={interview.id}>
                  <p className="font-medium">{interview.student_name} · {interview.inquiry_code}</p>
                  <p className="text-sm text-slate-600">
                    {formatInterviewDate(interview.schedule_date)} at {formatInterviewTime(interview.schedule_time)} · {interview.mode}
                  </p>
                  <p className="text-xs text-slate-500">{interview.location}</p>
                </li>
              ))}
            </ul>
            {count > data.length ? <p className="mt-3 text-xs text-slate-500">Showing the next {data.length} of {formatCount(count)} interviews.</p> : null}
          </>
        )}
      </CardContent>
    </Card>
  )
}

export function DashboardPage() {
  const { user } = useAuth()
  const today = new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(new Date())
  const permissions = new Set(user?.permissions ?? [])
  const canReadInquiries = permissions.has('inquiries.read')
  const canReadAdmissions = permissions.has('admissions.read')
  const canReadInterviews = permissions.has('interviews.read')
  const canReadUpcomingInterviewDetails = canReadInterviews && canReadInquiries
  const metrics: MetricDefinition[] = [
    { key: 'student_count', label: 'Students', permission: 'students.read', href: '/students', icon: GraduationCap },
    { key: 'teacher_count', label: 'Teachers', permission: 'teachers.read', href: '/teachers', icon: Users },
    { key: 'class_count', label: 'Classes', permission: 'classes.read', href: '/classes', icon: School },
    { key: 'subject_count', label: 'Subjects', permission: 'subjects.read', href: '/subjects', icon: BookOpen },
    { key: 'inquiry_count', label: 'Inquiries', permission: 'inquiries.read', href: '/inquiries', icon: ClipboardList },
    {
      key: 'pending_admission_count',
      label: 'Pending admissions',
      permission: 'admissions.read',
      href: '/admissions',
      icon: FileCheck2,
      description: 'Draft, submitted, documents pending, or in document review.',
    },
    {
      key: 'upcoming_interview_count',
      label: 'Upcoming interviews',
      permission: 'interviews.read',
      href: canReadInquiries ? '/interviews' : null,
      icon: CalendarClock,
    },
  ]
  const visibleMetrics = metrics.filter((metric) => permissions.has(metric.permission))
  const canReadAnyDashboardMetric = visibleMetrics.length > 0
  const summaryQuery = useQuery({
    queryKey: ['dashboard', 'summary'],
    queryFn: dashboardApi.summary,
    enabled: canReadAnyDashboardMetric,
  })
  const inquiriesQuery = useQuery({
    queryKey: ['dashboard', 'recent-inquiries'],
    queryFn: () => admissionsApi.inquiries.list(inquiryListParams, {}),
    enabled: canReadInquiries,
  })
  const summary = summaryQuery.data
  const chartCounts = summary?.admissions_by_status
    ? admissionStatuses.map((item) => ({
      ...item,
      count: summary.admissions_by_status?.[item.status as DashboardAdmissionStatus] ?? 0,
    }))
    : []
  const quickLinks = [
    { href: '/students', label: 'Manage students', permission: 'students.read', icon: GraduationCap },
    { href: '/teachers', label: 'Manage teachers', permission: 'teachers.read', icon: Users },
    { href: '/classes', label: 'Manage classes', permission: 'classes.read', icon: School },
    { href: '/inquiries', label: 'Review inquiries', permission: 'inquiries.read', icon: ClipboardList },
    { href: '/interviews', label: 'Manage interviews', permission: 'interviews.read', icon: CalendarClock },
    { href: '/admissions', label: 'Review applications', permission: 'admissions.read', icon: FileCheck2 },
  ].filter((item) => permissions.has(item.permission) && (item.href !== '/interviews' || canReadInquiries))

  return (
    <div className="animate-enter grid gap-6">
      <section className="relative isolate min-h-56 overflow-hidden rounded-[1.75rem] bg-[linear-gradient(110deg,#112a48_0%,#174b60_100%)] px-6 py-7 text-white shadow-xl shadow-slate-950/10 sm:px-8 sm:py-9">
        <div aria-hidden="true" className="absolute -right-16 -top-32 size-80 rounded-full border border-white/10" />
        <div aria-hidden="true" className="absolute -right-3 -top-20 size-56 rounded-full border border-white/10" />
        <div className="relative z-10 max-w-2xl">
          <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-teal-100">
            <School aria-hidden="true" className="size-4" />
            School overview <span aria-hidden="true">·</span> {today}
          </p>
          <h1 className="mt-3 font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
            Dashboard
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-slate-200 sm:text-base">
            Welcome back{user?.first_name ? `, ${user.first_name}` : ''}. Your school activity, admissions, and day-to-day operations in one place.
          </p>
          <p className="mt-4 text-xs leading-5 text-slate-300">
            Summary data is limited to the information your account is allowed to access.
          </p>
        </div>
        <SchoolScene className="pointer-events-none absolute -bottom-4 right-0 hidden w-[min(42%,25rem)] opacity-95 sm:block" />
      </section>
      {!canReadAnyDashboardMetric ? (
        <EmptyState title="No dashboard metrics available" description="Your account does not have permission to read the school or admissions summary APIs." />
      ) : (
        <>
          {summaryQuery.error ? (
            <ErrorState title="Dashboard summary unavailable" description={toApiError(summaryQuery.error).message} onRetry={() => void summaryQuery.refetch()} />
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {visibleMetrics.map((metric) => (
              <MetricCard
                error={summaryQuery.error}
                isLoading={summaryQuery.isLoading}
                key={metric.key}
                metric={metric}
                onRetry={() => void summaryQuery.refetch()}
                value={summary?.[metric.key]}
              />
            ))}
          </div>
          <div className="grid gap-6 xl:grid-cols-2">
            {canReadAdmissions ? (
              <Suspense fallback={<LoadingState label="Loading admissions chart" />}>
                <AdmissionStatusChart
                  counts={chartCounts}
                  error={summaryQuery.error}
                  isLoading={summaryQuery.isLoading}
                  onRetry={() => void summaryQuery.refetch()}
                />
              </Suspense>
            ) : null}
            {canReadInquiries ? (
              <RecentInquiries
                data={inquiriesQuery.data}
                error={inquiriesQuery.error}
                isLoading={inquiriesQuery.isLoading}
                onRetry={() => void inquiriesQuery.refetch()}
              />
            ) : null}
            {canReadUpcomingInterviewDetails && summary ? (
              <UpcomingInterviews
                count={summary.upcoming_interview_count ?? 0}
                data={summary.upcoming_interviews}
                timezone={summary.school_timezone}
              />
            ) : null}
          </div>
          {quickLinks.length > 0 ? (
            <section aria-labelledby="dashboard-quick-links" className="grid gap-3">
              <div>
                <h2 className="text-lg font-semibold tracking-tight" id="dashboard-quick-links">Quick access</h2>
                <p className="mt-1 text-sm text-muted-foreground">Jump to the areas available to your account.</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {quickLinks.map((item) => {
                  const Icon = item.icon
                  return (
                    <Link
                      className="group flex min-h-16 items-center gap-3 rounded-2xl border border-border/80 bg-white px-4 py-3 text-sm font-medium shadow-sm transition-all hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      key={item.href}
                      to={item.href}
                    >
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary/70 text-primary transition-colors group-hover:bg-primary group-hover:text-white">
                        <Icon aria-hidden="true" className="size-[18px]" />
                      </span>
                      <span className="flex-1">{item.label}</span>
                      <ArrowRight aria-hidden="true" className="size-4 text-muted-foreground transition-transform group-hover:translate-x-1" />
                    </Link>
                  )
                })}
              </div>
            </section>
          ) : null}
        </>
      )}
    </div>
  )
}
