import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  FileText,
  GraduationCap,
  Mail,
  Pencil,
  Phone,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { SchoolScene } from '@/components/illustrations/school-scene'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ErrorState, SuccessState } from '@/components/ui/async-state'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { PageHeader } from '@/components/ui/page-header'
import { PublicHeaderActions, PublicSchoolNavigation } from '@/components/layout/public-school-navigation'
import {
  admissionsApi,
  OPTIONAL_ADMISSION_DOCUMENT_TYPES,
  REQUIRED_ADMISSION_DOCUMENT_TYPES,
  type DocumentType,
  type PublicInquiryStatus,
} from '@/features/admissions/admissions-api'
import { toApiError } from '@/lib/api/api-error'
import {
  personNamePattern,
  personNameValidationMessage,
  tenDigitPhonePattern,
  tenDigitPhoneValidationMessage,
} from '@/lib/validation'
import { formatInterviewDate, formatInterviewTime } from '@/lib/school-date-time'

function PublicPortalLayout() {
  return (
    <div className="public-portal min-h-screen text-slate-950">
      <header className="border-b border-border bg-background">
        <div className="bg-slate-900">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
            <Link className="flex min-w-0 items-center gap-3 font-semibold text-white" to="/apply">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-slate-950 shadow-md shadow-black/20">
                <GraduationCap aria-hidden="true" size={22} />
              </span>
              <span className="truncate tracking-tight">RPS School <span className="font-normal text-teal-200">· Parent portal</span></span>
            </Link>
            <PublicHeaderActions />
          </div>
        </div>
        <div className="mx-auto max-w-6xl px-4 py-2 sm:px-6">
          <PublicSchoolNavigation />
        </div>
      </header>
      <main className="animate-enter mx-auto grid w-full max-w-6xl gap-6 px-4 py-8 sm:px-6 sm:py-10">
        <Outlet />
      </main>
      <footer className="border-t border-border bg-white px-4 py-5 text-center text-xs text-muted-foreground">
        RPS School Management · Parent admission services
      </footer>
    </div>
  )
}

const inquirySchema = z.object({
  first_name: z.string().trim().min(1, 'Enter the student first name.').max(100).regex(personNamePattern, personNameValidationMessage),
  middle_name: z.string().trim().max(100).refine((value) => !value || personNamePattern.test(value), personNameValidationMessage).optional(),
  last_name: z.string().trim().min(1, 'Enter the student last name.').max(100).regex(personNamePattern, personNameValidationMessage),
  gender: z.enum(['male', 'female', 'other']),
  father_name: z.string().trim().min(1, 'Enter a parent or guardian name.').max(200).regex(personNamePattern, personNameValidationMessage),
  date_of_birth: z.iso.date().refine((value) => value <= new Date().toISOString().slice(0, 10), 'Date of birth cannot be in the future.'),
  student_mobile: z.string().trim().refine((value) => !value || tenDigitPhonePattern.test(value), tenDigitPhoneValidationMessage).optional(),
  parent_mobile: z.string().trim().regex(tenDigitPhonePattern, 'Enter a 10-digit parent mobile number.'),
  email: z.string().trim().email('Enter a valid parent email address.'),
  address: z.string().trim().min(5, 'Enter an address of at least 5 characters.'),
  last_school: z.string().trim().min(1, 'Enter the last school attended.').max(255),
  current_class: z.string().trim().min(1, 'Enter the current class or grade.').max(100),
  admission_for_class: z.string().trim().min(1, 'Enter the requested class or grade.').max(100),
})

type InquiryValues = z.infer<typeof inquirySchema>

const initialInquiryValues: InquiryValues = {
  first_name: '',
  middle_name: '',
  last_name: '',
  gender: 'male',
  father_name: '',
  date_of_birth: '',
  student_mobile: '',
  parent_mobile: '',
  email: '',
  address: '',
  last_school: '',
  current_class: '',
  admission_for_class: '',
}

const requiredInquiryFields: (keyof InquiryValues)[] = [
  'first_name',
  'last_name',
  'gender',
  'father_name',
  'date_of_birth',
  'parent_mobile',
  'email',
  'address',
  'last_school',
  'current_class',
  'admission_for_class',
]

function downloadInquiryReceipt(
  inquiryCode: string,
  status: string,
  values: InquiryValues | undefined,
) {
  const studentName = [values?.first_name, values?.middle_name, values?.last_name]
    .filter(Boolean)
    .join(' ') || 'Not provided'
  const receipt = [
    '============================================================',
    'RPS SCHOOL ROH - PARENT ADMISSION PORTAL',
    'ADMISSION INQUIRY CONFIRMATION',
    '============================================================',
    '',
    `Inquiry ID       : ${inquiryCode}`,
    `Student          : ${studentName}`,
    `Requested class  : ${values?.admission_for_class || 'Not provided'}`,
    `Current status   : ${status}`,
    `Receipt generated: ${new Date().toLocaleString()}`,
    '',
    'WHAT HAPPENS NEXT',
    '1. Save this Inquiry ID for future status checks.',
    '2. The admissions team will review your inquiry and contact you if needed.',
    '3. Check your status online for interview and admission updates.',
    '',
    'Use this Inquiry ID together with the registered parent email and mobile number',
    'to verify access on the inquiry status page.',
    '',
    'RPS School Roh | +91 8967558216 | rpsschoolroh@gmail.com',
    '============================================================',
  ].join('\n')
  const receiptUrl = URL.createObjectURL(
    new Blob([receipt], { type: 'text/plain;charset=utf-8' }),
  )
  const link = document.createElement('a')
  link.href = receiptUrl
  link.download = `RPS_School_Inquiry_${inquiryCode}.txt`
  document.body.append(link)
  try {
    link.click()
  } finally {
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(receiptUrl), 1000)
  }
}

export function PublicInquiryPage() {
  const [duplicateSubmission, setDuplicateSubmission] = useState<InquiryValues | null>(null)
  const [duplicateDialogOpen, setDuplicateDialogOpen] = useState(false)
  const [confirmationFeedback, setConfirmationFeedback] = useState<string | null>(null)
  const form = useForm<InquiryValues>({
    resolver: zodResolver(inquirySchema),
    defaultValues: initialInquiryValues,
  })
  const values = useWatch({ control: form.control })
  const completion = Math.round(
    (requiredInquiryFields.filter((field) => (values[field] ?? '').trim().length > 0).length /
      requiredInquiryFields.length) *
      100,
  )
  const mutation = useMutation({
    mutationFn: (values: InquiryValues) => admissionsApi.public.createInquiry({
      ...values,
      middle_name: values.middle_name || null,
      student_mobile: values.student_mobile || null,
    }),
    onSuccess: () => {
      form.reset(initialInquiryValues)
      setDuplicateSubmission(null)
      setDuplicateDialogOpen(false)
    },
    onError: (submissionError, values) => {
      if (toApiError(submissionError).status === 409) {
        setDuplicateSubmission(values)
        setDuplicateDialogOpen(true)
      }
    },
  })
  const copyInquiryId = async () => {
    const inquiryCode = mutation.data?.inquiry_code
    if (!inquiryCode) return
    try {
      await navigator.clipboard.writeText(inquiryCode)
      setConfirmationFeedback(`Inquiry ID ${inquiryCode} copied.`)
    } catch {
      setConfirmationFeedback('Could not copy the ID. Select and copy it from the receipt card.')
    }
  }
  const downloadReceipt = () => {
    if (!mutation.data) return
    try {
      downloadInquiryReceipt(mutation.data.inquiry_code, mutation.data.status, mutation.variables)
      setConfirmationFeedback('Your inquiry receipt has been downloaded.')
    } catch {
      setConfirmationFeedback('Could not download the receipt. Please try again or copy the Inquiry ID.')
    }
  }
  const shareInquiry = async () => {
    const inquiryCode = mutation.data?.inquiry_code
    if (!inquiryCode) return
    const statusUrl = new URL('/application/status', window.location.origin).toString()
    const shareText = [
      `RPS School Roh inquiry received. Inquiry ID: ${inquiryCode}.`,
      'Keep this ID with the registered parent email and mobile number to check status.',
    ].join(' ')
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({
          title: 'RPS School Roh inquiry',
          text: shareText,
          url: statusUrl,
        })
        setConfirmationFeedback('Inquiry details shared.')
        return
      }
      if (typeof navigator.clipboard?.writeText === 'function') {
        await navigator.clipboard.writeText(`${shareText} ${statusUrl}`)
        setConfirmationFeedback('Share message copied. Paste it into WhatsApp or email.')
        return
      }
      setConfirmationFeedback('Sharing is not available here. Copy the Inquiry ID and status link instead.')
    } catch (shareError) {
      if (shareError instanceof Error && shareError.name === 'AbortError') return
      setConfirmationFeedback('Sharing failed. Please copy the Inquiry ID and status link instead.')
    }
  }
  const error = mutation.error ? toApiError(mutation.error) : null
  const duplicateDetails = duplicateSubmission
    ? [
      {
        label: 'Student name',
        value: [duplicateSubmission.first_name, duplicateSubmission.middle_name, duplicateSubmission.last_name]
          .filter(Boolean)
          .join(' '),
      },
      { label: 'Gender', value: duplicateSubmission.gender },
      { label: 'Date of birth', value: duplicateSubmission.date_of_birth },
      { label: 'Parent or guardian', value: duplicateSubmission.father_name },
      { label: 'Parent mobile', value: duplicateSubmission.parent_mobile },
      { label: 'Parent email', value: duplicateSubmission.email },
      { label: 'Student mobile', value: duplicateSubmission.student_mobile || 'Not provided' },
      { label: 'Residential address', value: duplicateSubmission.address },
      { label: 'Last school attended', value: duplicateSubmission.last_school },
      { label: 'Current class or grade', value: duplicateSubmission.current_class },
      { label: 'Requested class or grade', value: duplicateSubmission.admission_for_class },
    ]
    : []

  return (
    <div className="admission-inquiry-page relative isolate grid w-full gap-7 lg:grid-cols-[minmax(0,7fr)_minmax(18rem,5fr)] lg:items-start">
      <div aria-hidden="true" className="admission-inquiry-doodles pointer-events-none absolute inset-0 z-0 overflow-hidden">
        <Pencil className="admission-doodle admission-doodle-pencil absolute left-1 top-32 size-12 text-amber-500 sm:left-4 sm:size-16" />
        <Sparkles className="admission-doodle admission-doodle-sparkle absolute right-3 top-64 size-8 text-sky-500 sm:right-6 sm:size-10" />
        <BookOpen className="admission-doodle admission-doodle-book absolute bottom-28 left-2 hidden size-14 text-emerald-600 sm:block" />
        <Sparkles className="admission-doodle admission-doodle-star absolute bottom-16 right-3 hidden size-7 text-rose-400 sm:block" />
      </div>
      <section
        aria-label={mutation.data ? 'Inquiry submitted' : 'Start an admission inquiry'}
        className="relative z-10 min-w-0"
      >
        {mutation.data ? (
          <div aria-labelledby="inquiry-confirmation-title" className="admission-confirmation rounded-3xl border border-emerald-200 bg-white p-6 shadow-lg shadow-emerald-950/5 sm:p-8" role="status">
            <div className="flex items-center gap-2">
              <span className="flex size-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <CheckCircle2 aria-hidden="true" size={24} />
              </span>
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                Inquiry received · {mutation.data.status}
              </span>
            </div>
            <h1 className="mt-4 text-2xl font-semibold tracking-tight text-slate-950" id="inquiry-confirmation-title">
              Inquiry submitted successfully
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">{mutation.data.message}</p>
            <div className="mt-6 rounded-2xl border-2 border-emerald-300 bg-gradient-to-br from-emerald-50 via-teal-50 to-amber-50 p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-900">Your Inquiry ID</p>
                  <p className="mt-1 break-all font-mono text-2xl font-extrabold tracking-wider text-emerald-950 sm:text-3xl">
                    {mutation.data.inquiry_code}
                  </p>
                </div>
                <div className="grid gap-1 text-right text-xs text-slate-600">
                  <span>{[mutation.variables?.first_name, mutation.variables?.middle_name, mutation.variables?.last_name].filter(Boolean).join(' ')}</span>
                  <span>Requested class: {mutation.variables?.admission_for_class}</span>
                </div>
              </div>
              <p className="mt-3 border-t border-emerald-200 pt-3 text-sm leading-6 text-teal-950">
                Save this ID. You will need it with your registered parent email and mobile number to verify access and check your inquiry status.
              </p>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button onClick={copyInquiryId} size="sm" type="button" variant="outline">
                <Copy aria-hidden="true" />
                Copy ID
              </Button>
              <Button onClick={downloadReceipt} size="sm" type="button" variant="outline">
                <Download aria-hidden="true" />
                Download receipt
              </Button>
              <Button onClick={shareInquiry} size="sm" type="button" variant="outline">
                <Share2 aria-hidden="true" />
                Share
              </Button>
            </div>
            {confirmationFeedback ? (
              <p aria-live="polite" className="mt-2 text-sm text-teal-800" role="status">
                {confirmationFeedback}
              </p>
            ) : null}
            <section aria-labelledby="inquiry-next-steps-title" className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="text-sm font-bold text-slate-950" id="inquiry-next-steps-title">What happens next?</h2>
                <span className="text-xs font-semibold text-emerald-800">3 simple steps</span>
              </div>
              <ol className="grid gap-2 sm:grid-cols-3">
                <li className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-white p-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-emerald-800 text-xs font-bold text-white">1</span>
                  <span>
                    <strong className="block text-xs text-slate-900">Save your ID</strong>
                    <span className="mt-1 block text-[11px] leading-4 text-slate-600">Keep it for status checks.</span>
                  </span>
                </li>
                <li className="flex items-start gap-2 rounded-xl border border-sky-200 bg-white p-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-sky-700 text-xs font-bold text-white">2</span>
                  <span>
                    <strong className="block text-xs text-slate-900">Wait for review</strong>
                    <span className="mt-1 block text-[11px] leading-4 text-slate-600">The admissions team will contact you if needed.</span>
                  </span>
                </li>
                <li className="flex items-start gap-2 rounded-xl border border-amber-200 bg-white p-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-amber-400 text-xs font-bold text-slate-950">3</span>
                  <span>
                    <strong className="block text-xs text-slate-900">Track updates</strong>
                    <span className="mt-1 block text-[11px] leading-4 text-slate-600">Check interview and admission instructions online.</span>
                  </span>
                </li>
              </ol>
            </section>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                className="inline-flex h-9 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/80 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                state={{ inquiryCode: mutation.data.inquiry_code }}
                to="/application/status"
              >
                Check your status
              </Link>
              <Button
                onClick={() => {
                  form.reset(initialInquiryValues)
                  mutation.reset()
                  setConfirmationFeedback(null)
                }}
                type="button"
                variant="outline"
              >
                Apply new inquiry
              </Button>
            </div>
            <div className="mt-6 border-t border-slate-200 pt-4">
              <p className="text-xs font-bold text-slate-900">Need help?</p>
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
                <a className="inline-flex items-center gap-2 text-sm font-semibold text-teal-800 hover:text-teal-950" href="tel:+918967558216">
                  <Phone aria-hidden="true" className="size-4" />
                  +91 8967558216
                </a>
                <a className="inline-flex items-center gap-2 text-sm font-semibold text-teal-800 hover:text-teal-950" href="mailto:rpsschoolroh@gmail.com">
                  <Mail aria-hidden="true" className="size-4" />
                  rpsschoolroh@gmail.com
                </a>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="admission-inquiry-heading animate-enter mb-6 sm:mb-8">
              <p className="admission-inquiry-eyebrow">
                <span aria-hidden="true" className="size-2 animate-pulse rounded-full bg-amber-400" />
                Academic Session 2026–2027 Open
              </p>
              <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
                Start an admission inquiry
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
                Complete this form to send an admission inquiry. Once submitted, keep the inquiry ID to check its status or update your details.
              </p>
            </div>
            {error ? (
              <div className="mb-5">
                {error.status === 409 ? (
                  <Alert className="border-2 border-rose-300 bg-rose-50 p-4 text-rose-950 shadow-md shadow-rose-950/5">
                    <AlertTriangle aria-hidden="true" className="size-5 text-rose-700" />
                    <AlertTitle className="text-base font-bold text-rose-950">Possible duplicate inquiry</AlertTitle>
                    <AlertDescription className="mt-1 text-rose-900">
                      <p>{error.message}</p>
                      <p>We’ve kept the details you submitted. Review them before trying again, or contact RPS School if they’re correct.</p>
                      {duplicateSubmission ? (
                        <Button
                          className="mt-3 border-rose-300 bg-white text-rose-950 hover:bg-rose-100"
                          onClick={() => setDuplicateDialogOpen(true)}
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          View submitted details
                        </Button>
                      ) : null}
                    </AlertDescription>
                  </Alert>
                ) : (
                  <ErrorState title="Inquiry submission failed" description={error.message} />
                )}
              </div>
            ) : null}
            <Card className="admission-inquiry-card border border-white/80 bg-white/95 shadow-xl shadow-slate-900/10 backdrop-blur-md">
              <CardHeader className="admission-inquiry-card-header flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 bg-gradient-to-r from-sky-50/90 via-white to-amber-50/70 sm:flex-row">
                <div>
                  <CardTitle className="flex items-center gap-2 text-lg font-semibold text-slate-950">
                    <span className="flex size-9 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
                      <GraduationCap aria-hidden="true" className="size-5" />
                    </span>
                    Student and parent details
                  </CardTitle>
                  <CardDescription className="mt-1.5">
                    Fields marked * are required. Please provide accurate information so the school can review your inquiry.
                  </CardDescription>
                </div>
                <div className="admission-progress">
                  <div
                    aria-label="Required fields completed"
                    aria-valuemax={100}
                    aria-valuemin={0}
                    aria-valuenow={completion}
                    className="admission-progress-track"
                    role="progressbar"
                  >
                    <span className="admission-progress-fill" style={{ width: `${completion}%` }} />
                  </div>
                  <span aria-hidden="true" className="admission-progress-label">{completion}%</span>
                </div>
              </CardHeader>
              <CardContent className="p-5 sm:p-7">
                <form
                  className="grid gap-x-4 gap-y-5 sm:grid-cols-2"
                  noValidate
                  onChange={() => {
                    if (duplicateSubmission) {
                      setDuplicateSubmission(null)
                      setDuplicateDialogOpen(false)
                      mutation.reset()
                    }
                  }}
                  onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
                >
                  <FormField error={form.formState.errors.first_name?.message} label="Student first name" required>
                    {({ id, describedBy }) => <Input id={id} aria-describedby={describedBy} {...form.register('first_name')} />}
                  </FormField>
                  <FormField error={form.formState.errors.middle_name?.message} label="Student middle name">
                    {({ id, describedBy }) => <Input id={id} aria-describedby={describedBy} {...form.register('middle_name')} />}
                  </FormField>
                  <FormField error={form.formState.errors.last_name?.message} label="Student last name" required>
                    {({ id, describedBy }) => <Input id={id} aria-describedby={describedBy} {...form.register('last_name')} />}
                  </FormField>
                  <FormField error={form.formState.errors.gender?.message} label="Gender" required>
                    {({ id, describedBy }) => (
                      <select id={id} aria-describedby={describedBy} className="h-10 rounded-lg border border-input bg-white px-3 text-sm" {...form.register('gender')}>
                        <option value="male">Male</option><option value="female">Female</option><option value="other">Other</option>
                      </select>
                    )}
                  </FormField>
                  <FormField error={form.formState.errors.father_name?.message} label="Parent or guardian name" required>
                    {({ id, describedBy }) => <Input id={id} aria-describedby={describedBy} {...form.register('father_name')} />}
                  </FormField>
                  <FormField error={form.formState.errors.date_of_birth?.message} label="Date of birth" required>
                    {({ id, describedBy }) => <Input id={id} max={new Date().toISOString().slice(0, 10)} type="date" aria-describedby={describedBy} {...form.register('date_of_birth')} />}
                  </FormField>
                  <FormField error={form.formState.errors.parent_mobile?.message} label="Parent mobile" required description="Used with the inquiry code to verify access to this application.">
                    {({ id, describedBy }) => <Input id={id} inputMode="numeric" maxLength={10} type="tel" autoComplete="tel" aria-describedby={describedBy} {...form.register('parent_mobile')} />}
                  </FormField>
                  <FormField error={form.formState.errors.student_mobile?.message} label="Student mobile">
                    {({ id, describedBy }) => <Input id={id} inputMode="numeric" maxLength={10} type="tel" aria-describedby={describedBy} {...form.register('student_mobile')} />}
                  </FormField>
                  <FormField error={form.formState.errors.email?.message} label="Parent email" required description="Use this same email for status checks and updates.">
                    {({ id, describedBy }) => <Input id={id} type="email" autoComplete="email" aria-describedby={describedBy} {...form.register('email')} />}
                  </FormField>
                  <FormField error={form.formState.errors.address?.message} label="Residential address" required>
                    {({ id, describedBy }) => <Input id={id} aria-describedby={describedBy} {...form.register('address')} />}
                  </FormField>
                  <FormField error={form.formState.errors.last_school?.message} label="Last school attended" required>
                    {({ id, describedBy }) => <Input id={id} aria-describedby={describedBy} {...form.register('last_school')} />}
                  </FormField>
                  <FormField error={form.formState.errors.current_class?.message} label="Current class or grade" required>
                    {({ id, describedBy }) => <Input id={id} aria-describedby={describedBy} {...form.register('current_class')} />}
                  </FormField>
                  <FormField error={form.formState.errors.admission_for_class?.message} label="Requested class or grade" required>
                    {({ id, describedBy }) => <Input id={id} aria-describedby={describedBy} {...form.register('admission_for_class')} />}
                  </FormField>
                  <div className="admission-inquiry-actions flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5 sm:col-span-2">
                    <Button className="admission-submit-button" disabled={mutation.isPending} size="lg" type="submit">
                      {mutation.isPending ? 'Submitting inquiry…' : 'Submit inquiry'}
                      {!mutation.isPending ? <span aria-hidden="true">→</span> : null}
                    </Button>
                    <Link className="text-sm font-semibold text-teal-800 underline-offset-4 hover:text-teal-950 hover:underline" to="/application/status">
                      Already applied? Check your status
                    </Link>
                  </div>
                </form>
              </CardContent>
            </Card>
          </>
        )}
      </section>
      <aside className="admission-scene-card relative z-10 order-last overflow-hidden rounded-3xl border border-teal-800/40 bg-gradient-to-b from-[#133c4b] via-[#0e3340] to-[#09212a] p-5 text-white shadow-2xl shadow-teal-950/20 sm:p-7 lg:sticky lg:top-6 lg:order-none">
        <div aria-hidden="true" className="admission-scene-orb admission-scene-orb-one" />
        <div aria-hidden="true" className="admission-scene-orb admission-scene-orb-two" />
        <div className="relative z-10">
          <span className="inline-flex items-center gap-2 rounded-full border border-amber-300/30 bg-amber-300/10 px-3 py-1 text-[11px] font-bold tracking-[0.14em] text-amber-200">
            <span className="size-1.5 rounded-full bg-amber-300" />
            ADMISSIONS
          </span>
          <h2 className="mt-3 text-2xl font-bold tracking-tight text-white">A bright start begins here</h2>
          <p className="mt-2 text-sm leading-6 text-slate-200">
            Submit an inquiry without a staff account. Keep the inquiry code and use the parent contact details to verify access later.
          </p>
          <div className="mt-5 grid gap-2.5">
            <Link
              className="admission-scene-link"
              to="/application/status"
            >
              Already applied? Check your status
              <span aria-hidden="true">→</span>
            </Link>
            <Link
              className="admission-scene-link admission-scene-link-secondary"
              to="/application/update"
            >
              Update inquiry details
              <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
        <div className="admission-scene-art relative z-10 mx-auto mt-3 w-full max-w-[25rem]">
          <SchoolScene className="school-scene-float block w-full drop-shadow-lg" />
        </div>
      </aside>
      <Dialog
        onOpenChange={setDuplicateDialogOpen}
        open={duplicateDialogOpen && duplicateSubmission !== null}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-rose-950">
              Student inquiry already exists
            </DialogTitle>
            <DialogDescription className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-800">
              Student inquiry already exists. Please contact school administration.
            </DialogDescription>
          </DialogHeader>
          {duplicateSubmission ? (
            <>
              <dl className="grid gap-2 sm:grid-cols-2">
                {duplicateDetails.map(({ label, value }) => (
                  <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3" key={label}>
                    <dt className="text-xs font-semibold text-slate-500">{label}</dt>
                    <dd className="mt-1 break-words text-sm font-medium text-slate-900">
                      {value || 'Not provided'}
                    </dd>
                  </div>
                ))}
              </dl>
              <div className="rounded-xl border border-teal-200 bg-teal-50 p-4">
                <h3 className="text-sm font-bold text-teal-950">Contact RPS School</h3>
                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
                  <a
                    className="inline-flex items-center gap-2 text-sm font-semibold text-teal-800 hover:text-teal-950"
                    href="tel:+918967558216"
                  >
                    <Phone aria-hidden="true" className="size-4" />
                    +91 8967558216
                  </a>
                  <a
                    className="inline-flex items-center gap-2 text-sm font-semibold text-teal-800 hover:text-teal-950"
                    href="mailto:rpsschoolroh@gmail.com"
                  >
                    <Mail aria-hidden="true" className="size-4" />
                    rpsschoolroh@gmail.com
                  </a>
                </div>
              </div>
              <DialogFooter>
                <Button onClick={() => setDuplicateDialogOpen(false)} type="button">
                  Review and resubmit
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}

const credentialsSchema = z.object({
  inquiry_code: z.string().trim().min(5).max(20),
  email: z.string().trim().email('Enter the email used on the inquiry.'),
  parent_mobile: z.string().trim().regex(tenDigitPhonePattern, 'Enter a 10-digit parent mobile number.'),
})

type Credentials = z.infer<typeof credentialsSchema>

function InquiryCredentialsForm({
  onSubmit,
  isPending,
  buttonLabel,
  initialInquiryCode = '',
}: {
  onSubmit: (values: Credentials) => void
  isPending: boolean
  buttonLabel: string
  initialInquiryCode?: string
}) {
  const form = useForm<Credentials>({
    resolver: zodResolver(credentialsSchema),
    defaultValues: { inquiry_code: initialInquiryCode, email: '', parent_mobile: '' },
  })

  return (
    <form className="inquiry-credentials-form grid items-start gap-4 sm:grid-cols-3" noValidate onSubmit={form.handleSubmit(onSubmit)}>
      <FormField error={form.formState.errors.inquiry_code?.message} label="Inquiry code" required description="Found on the inquiry submission confirmation.">
        {({ id, describedBy }) => <Input id={id} autoComplete="off" aria-describedby={describedBy} {...form.register('inquiry_code')} />}
      </FormField>
      <FormField error={form.formState.errors.email?.message} label="Parent email" required>
        {({ id, describedBy }) => <Input id={id} type="email" autoComplete="email" aria-describedby={describedBy} {...form.register('email')} />}
      </FormField>
      <FormField error={form.formState.errors.parent_mobile?.message} label="Parent mobile" required>
        {({ id, describedBy }) => <Input id={id} type="tel" autoComplete="tel" aria-describedby={describedBy} {...form.register('parent_mobile')} />}
      </FormField>
      <div className="sm:col-span-3">
        <Button disabled={isPending} type="submit">{isPending ? 'Checking…' : buttonLabel}</Button>
      </div>
    </form>
  )
}

const documentLabels: Record<DocumentType, string> = {
  progress_report: 'Progress report',
  transfer_certificate: 'Transfer certificate',
  migration_certificate: 'Migration certificate',
  character_certificate: 'Character certificate',
  student_aadhar: 'Student Aadhaar document',
  parent_aadhar: 'Parent Aadhaar document',
}

const documentIcons: Record<DocumentType, string> = {
  progress_report: '📊',
  transfer_certificate: '📜',
  student_aadhar: '🪪',
  parent_aadhar: '🧾',
  migration_certificate: '✈️',
  character_certificate: '🏅',
}

const requiredAdmissionDocuments = REQUIRED_ADMISSION_DOCUMENT_TYPES
const optionalAdmissionDocuments = OPTIONAL_ADMISSION_DOCUMENT_TYPES
const submissionDocumentTypes = [...requiredAdmissionDocuments, ...optionalAdmissionDocuments]

function PublicAdmissionDocumentUploads({
  credentials,
  documents,
  onUploaded,
}: {
  credentials: Credentials
  documents: NonNullable<PublicInquiryStatus['admission']>['documents']
  onUploaded: () => void
}) {
  const [files, setFiles] = useState<Partial<Record<DocumentType, File>>>({})
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const uploadMutation = useMutation({
    mutationFn: ({ type, file }: { type: DocumentType; file: File }) =>
      admissionsApi.public.uploadAdmissionDocument(credentials, type, file),
    onSuccess: (_, variables) => {
      setFiles((current) => {
        const next = { ...current }
        delete next[variables.type]
        return next
      })
      setErrorMessage(null)
      onUploaded()
    },
    onError: (error) => setErrorMessage(toApiError(error).message),
  })
  const documentsByType = new Map((documents ?? []).map((document) => [document.document_type, document]))
  const needsUpload = requiredAdmissionDocuments.filter((type) => {
    const document = documentsByType.get(type)
    return !document || document.verification_status === 'REJECTED'
  }).concat(optionalAdmissionDocuments.filter((type) => {
    const document = documentsByType.get(type)
    return !document || document.verification_status === 'REJECTED'
  }))

  if (!needsUpload.length) return null

  return (
    <section className="grid gap-3">
      <h3 className="font-semibold">Upload missing or rejected documents</h3>
      {errorMessage ? <ErrorState title="Document upload failed" description={errorMessage} /> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        {needsUpload.map((type) => (
          <div className="grid gap-2 rounded-lg border p-3" key={type}>
            <label className="text-sm font-medium" htmlFor={`application-document-${type}`}>{documentLabels[type]}</label>
            <input
              accept=".pdf,.jpg,.jpeg,.png"
              className="block w-full text-sm"
              id={`application-document-${type}`}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0]
                if (file) setFiles((current) => ({ ...current, [type]: file }))
              }}
              type="file"
            />
            <Button
              disabled={!files[type] || uploadMutation.isPending}
              onClick={() => {
                const file = files[type]
                if (file) uploadMutation.mutate({ type, file })
              }}
              size="sm"
              type="button"
            >
              {uploadMutation.isPending ? 'Uploading…' : 'Upload document'}
            </Button>
          </div>
        ))}
      </div>
      <p className="text-xs text-slate-500">PDF, JPG, JPEG, or PNG files up to the configured upload limit are accepted.</p>
    </section>
  )
}

function InquiryProgress({
  status,
  credentials,
  isRefreshing,
  onRefresh,
}: {
  status: PublicInquiryStatus
  credentials: Credentials
  isRefreshing: boolean
  onRefresh: () => void
}) {
  const [letterError, setLetterError] = useState<string | null>(null)
  const [letterUrl, setLetterUrl] = useState<string | null>(null)
  const [showLetterPreview, setShowLetterPreview] = useState(false)
  const [roomIdCopied, setRoomIdCopied] = useState(false)
  const [roomIdCopyError, setRoomIdCopyError] = useState<string | null>(null)
  useEffect(() => () => {
    if (letterUrl) URL.revokeObjectURL(letterUrl)
  }, [letterUrl])
  const letterMutation = useMutation<Blob, unknown, 'view' | 'download'>({
    mutationFn: () => admissionsApi.public.downloadAdmissionLetter(
      credentials.inquiry_code,
      credentials.email,
      credentials.parent_mobile,
    ),
    onSuccess: (blob, action) => {
      const url = URL.createObjectURL(blob)
      setLetterUrl(url)
      setShowLetterPreview(action === 'view')
      if (action === 'download') {
        const link = document.createElement('a')
        link.href = url
        link.download = `${status.admission?.student_code ?? 'RPS'}-admission.pdf`
        link.click()
      }
      setLetterError(null)
    },
    onError: (error) => setLetterError(toApiError(error).message),
  })
  const handleLetterAction = (action: 'view' | 'download') => {
    if (!letterUrl) {
      letterMutation.mutate(action)
      return
    }
    if (action === 'view') {
      setShowLetterPreview(true)
      return
    }
    const link = document.createElement('a')
    link.href = letterUrl
    link.download = `${status.admission?.student_code ?? 'RPS'}-admission.pdf`
    link.click()
  }
  const statusLabels: Record<string, string> = {
    PENDING: 'Inquiry received',
    UNDER_REVIEW: 'Under review',
    PROCESSING: 'Processing',
    INTERVIEW_SCHEDULED: 'Interview scheduled',
    INTERVIEW_PASS: 'Interview passed',
    INTERVIEW_FAIL: 'Interview not passed',
    DOCUMENT_PENDING: 'Documents needed',
    DOCUMENT_VERIFICATION: 'Documents under review',
    ADMISSION_SUCCESS: 'Admission confirmed',
    REJECTED: 'Not approved',
  }
  const statusTone = status.status === 'ADMISSION_SUCCESS'
    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
    : status.status === 'REJECTED' || status.status === 'INTERVIEW_FAIL'
      ? 'border-rose-200 bg-rose-50 text-rose-800'
      : 'border-amber-200 bg-amber-50 text-amber-900'
  const uploadedDocuments = status.admission
    ? Math.max(0, Math.min(status.admission.documents_uploaded, status.admission.documents_required))
    : 0
  const documentProgress = status.admission && status.admission.documents_required > 0
    ? Math.round((uploadedDocuments / status.admission.documents_required) * 100)
    : 0
  const requestedClassLabel = formatRequestedClass(status.admission_for_class)
  const currentMilestoneIndex = getAdmissionMilestoneIndex(status)
  const milestoneLabel = status.status === 'ADMISSION_SUCCESS'
    ? 'Admission Confirmed'
    : status.admission
      ? 'Application Submitted'
      : status.status === 'INTERVIEW_PASS'
        ? 'Eligible to Apply'
        : null
  const interviewLocation = status.latest_interview?.location.trim() ?? ''
  const isOnlineInterview = status.latest_interview?.mode.toUpperCase() === 'ONLINE'
  const copyInterviewLocation = async () => {
    if (!interviewLocation) return
    try {
      await navigator.clipboard.writeText(interviewLocation)
      setRoomIdCopied(true)
      setRoomIdCopyError(null)
    } catch {
      setRoomIdCopyError('Could not copy the interview details. Please copy them manually.')
    }
  }
  return (
    <Card className="admissions-status-card admission-inquiry-card">
      <CardHeader className="admissions-status-header gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-amber-300 shadow-md shadow-slate-950/15">
            <ClipboardCheck aria-hidden="true" size={22} />
          </span>
          <div className="min-w-0">
            <p className="text-[0.65rem] font-extrabold uppercase tracking-[0.15em] text-teal-100">Inquiry ID</p>
            <CardTitle className="mt-1 truncate text-lg font-bold text-white">
              {status.inquiry_code}
            </CardTitle>
            <p className="mt-1 text-xs font-medium text-sky-100">
              ({status.student_name || 'Student name unavailable'} · {requestedClassLabel})
            </p>
            <p className="mt-1 text-xs font-medium text-teal-100">
              Current status: <strong className="text-amber-300">{status.status}</strong>
            </p>
          </div>
        </div>
        <span className={`w-fit rounded-full border px-3 py-1.5 text-xs font-bold ${statusTone}`}>
          {statusLabels[status.status] ?? status.status.replaceAll('_', ' ')}
        </span>
      </CardHeader>
      <CardContent className="grid gap-6">
        <ol
          aria-label="Admission milestones"
          className="grid grid-cols-2 gap-2.5 rounded-2xl border border-slate-200/70 bg-slate-50/80 p-3 sm:grid-cols-5 sm:p-4"
        >
          {admissionStatusMilestones.map(({ key, label, icon }, index) => {
            const completed = index <= currentMilestoneIndex
            return (
              <li
                aria-current={index === currentMilestoneIndex ? 'step' : undefined}
                className={`flex min-h-20 items-center gap-2 rounded-xl border p-2.5 text-left ${
                  completed
                    ? 'border-emerald-200 bg-white shadow-sm'
                    : 'border-slate-200/60 bg-slate-100/60 opacity-70'
                }`}
                key={key}
              >
                <span aria-hidden="true" className="text-base">{icon}</span>
                <span className="min-w-0">
                  <span className={`block truncate text-[0.68rem] font-extrabold ${
                    completed ? 'text-slate-900' : 'text-slate-500'
                  }`}>
                    {label}
                  </span>
                  <span className={`mt-0.5 block text-[0.65rem] ${
                    completed ? 'font-bold text-emerald-700' : 'text-slate-500'
                  }`}>
                    {completed ? 'Completed' : 'Pending'}
                  </span>
                </span>
              </li>
            )
          })}
        </ol>
        {status.rejection_reason ? (
          <Alert variant="destructive"><AlertTitle>Application update</AlertTitle><AlertDescription>{status.rejection_reason}</AlertDescription></Alert>
        ) : null}
        {status.latest_interview || milestoneLabel ? (
          <section className="flex flex-col justify-between gap-4 rounded-2xl border border-amber-200/90 bg-gradient-to-r from-amber-50/90 via-yellow-50/70 to-emerald-50/70 p-4 text-sm sm:flex-row sm:items-center sm:p-5">
            {status.latest_interview ? (
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span aria-hidden="true">🎙️</span>
                  <h2 className="font-semibold text-slate-950">Latest interview</h2>
                  <span className={`rounded-full px-2.5 py-0.5 text-[0.68rem] font-extrabold shadow-sm ${
                    ['PASS', 'PASSED'].includes(status.latest_interview.result.toUpperCase())
                      ? 'bg-emerald-500 text-white'
                      : ['FAIL', 'FAILED', 'NOT_PASSED'].includes(status.latest_interview.result.toUpperCase())
                        ? 'bg-rose-500 text-white'
                        : 'bg-amber-500 text-white'
                  }`}>
                    Result: {status.latest_interview.result.toUpperCase()}
                  </span>
                </div>
                <p className="text-slate-700">
                  {formatInterviewDate(status.latest_interview.schedule_date)} at{' '}
                  {formatInterviewTime(status.latest_interview.schedule_time)} · {status.latest_interview.mode}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <span className="text-xs font-semibold text-slate-600">
                    {isOnlineInterview ? 'ZOOM' : 'Location'}:{' '}
                    {status.latest_interview.location || 'Not provided'} · Result: {status.latest_interview.result.toUpperCase()}
                  </span>
                  {interviewLocation ? (
                    <Button onClick={() => void copyInterviewLocation()} size="sm" type="button" variant="ghost">
                      <Copy aria-hidden="true" className="size-3.5" />
                      {roomIdCopied ? 'Copied' : isOnlineInterview ? 'Copy Room ID' : 'Copy location'}
                    </Button>
                  ) : null}
                </div>
                {roomIdCopyError ? <p className="text-xs font-medium text-rose-700" role="alert">{roomIdCopyError}</p> : null}
              </div>
            ) : null}
            {milestoneLabel ? (
              <div className="flex shrink-0 items-center gap-2 self-start rounded-2xl border border-emerald-200 bg-white px-3.5 py-2 shadow-sm sm:self-center">
                <span aria-hidden="true" className="admissions-workflow-icon text-2xl">🌟</span>
                <span className="text-left">
                  <span className="block text-[0.65rem] font-extrabold uppercase tracking-wider text-emerald-700">Milestone</span>
                  <span className="text-xs font-bold text-slate-900">{milestoneLabel}</span>
                </span>
              </div>
            ) : null}
          </section>
        ) : null}
        {status.admission ? (
          <section className="grid gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 text-sm sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-semibold text-slate-950">Admission application</h2>
                <p className="mt-1 text-slate-600">Application status: <strong className="text-slate-900">{status.admission.status ?? 'Not available'}</strong></p>
              </div>
              <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-emerald-900">
                Documents submitted: {status.admission.documents_uploaded} of {status.admission.documents_required}
              </span>
            </div>
            {status.admission.documents_required > 0 ? (
              <div
                aria-label="Admission documents submitted"
                aria-valuemax={status.admission.documents_required}
                aria-valuemin={0}
                aria-valuenow={uploadedDocuments}
                className="h-2 overflow-hidden rounded-full bg-white"
                role="progressbar"
              >
                <span
                  className="block h-full rounded-full bg-gradient-to-r from-emerald-700 to-teal-500 transition-[width]"
                  style={{ width: `${documentProgress}%` }}
                />
              </div>
            ) : null}
            {status.admission.documents?.length ? (
              <ul className="grid gap-2 sm:grid-cols-2">
                {status.admission.documents.map((document) => (
                  <li className="rounded-xl border border-white bg-white/80 px-3 py-2" key={document.document_type}>
                    <span className="font-medium text-slate-900">{documentLabels[document.document_type]}</span>
                    <span className={`ml-2 inline-flex rounded-full px-2 py-0.5 text-[0.65rem] font-bold ${
                      document.verification_status === 'VERIFIED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : document.verification_status === 'REJECTED'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-900'
                    }`}>
                      {document.verification_status}
                    </span>
                    {document.rejection_reason ? <span className="mt-1 block text-xs text-rose-700">{document.rejection_reason}</span> : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ) : null}
        {status.status === 'ADMISSION_SUCCESS' && status.admission?.student_code ? (
          <Alert>
            <AlertTitle>Congratulations! Admission confirmed</AlertTitle>
            <AlertDescription>
              {status.admission.student_name ?? 'Your child'} has been admitted to {status.admission.class_name}
              {status.admission.section ? `, Section ${status.admission.section}` : ''} for {status.admission.academic_year}.
              Student ID: <strong>{status.admission.student_code}</strong>
              {status.admission.roll_number ? ` · Roll number: ${status.admission.roll_number}` : ''}.
            </AlertDescription>
          </Alert>
        ) : null}
        {status.status === 'ADMISSION_SUCCESS' && status.admission?.student_code ? (
          <div className="grid gap-2">
            <Button
              className="w-fit"
              disabled={letterMutation.isPending}
              onClick={() => handleLetterAction('download')}
              type="button"
            >
              {letterMutation.isPending ? 'Preparing admission letter…' : 'Download admission letter (PDF)'}
            </Button>
            <Button
              className="w-fit"
              disabled={letterMutation.isPending}
              onClick={() => handleLetterAction('view')}
              type="button"
              variant="outline"
            >
              {letterMutation.isPending ? 'Preparing admission letter…' : 'View / print admission letter'}
            </Button>
            {showLetterPreview && letterUrl ? (
              <div className="grid gap-2">
                <iframe
                  className="h-[70vh] min-h-96 w-full rounded-md border border-slate-200"
                  src={letterUrl}
                  title="Admission letter PDF preview"
                />
                <a
                  className="w-fit text-sm font-medium text-teal-800 underline-offset-4 hover:underline"
                  href={letterUrl}
                  rel="noreferrer"
                  target="_blank"
                >
                  Open PDF in a new tab to print
                </a>
              </div>
            ) : null}
            {letterError ? <ErrorState title="Admission letter unavailable" description={letterError} /> : null}
          </div>
        ) : null}
        <section className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[0.65rem] font-extrabold uppercase tracking-[0.14em] text-emerald-800">Your journey</p>
              <h2 className="mt-1 font-heading text-lg font-semibold text-slate-950">Status history</h2>
            </div>
            <Button disabled={isRefreshing} onClick={onRefresh} size="sm" type="button" variant="outline">
              {isRefreshing ? 'Refreshing…' : 'Refresh inquiry history'}
            </Button>
          </div>
          {status.status_timeline.length ? (
            <ol aria-label="Status history" className="grid gap-2 sm:grid-cols-2">
              {status.status_timeline.map((entry, index) => (
                <li className="flex gap-3 rounded-xl border border-slate-200 bg-white p-3 text-sm shadow-sm shadow-slate-950/5" key={entry.id}>
                  <span
                    aria-label={`Stage ${index + 1}`}
                    className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-extrabold text-emerald-800"
                  >
                    {index + 1}
                  </span>
                  <span className="min-w-0">
                    <strong className="block text-slate-900">
                      {statusLabels[entry.to_status] ?? entry.to_status.replaceAll('_', ' ')}
                    </strong>
                    <span className="mt-1 block text-xs text-slate-500">
                    {new Date(entry.created_at).toLocaleString()}
                    {entry.change_reason ? ` · ${entry.change_reason}` : ''}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          ) : <p className="text-sm text-slate-500">No status history was returned.</p>}
        </section>
        {status.status === 'INTERVIEW_PASS' && !status.admission ? (
          <Alert className="border-emerald-200 bg-emerald-50">
            <AlertTitle>Interview passed and approved</AlertTitle>
            <AlertDescription className="grid gap-2">
              <span>
                Your interview has been successfully passed and approved by school management. Continue
                to the admission application to provide student and parent details and upload required documents.
              </span>
              <Link
                className="w-fit font-semibold text-teal-800 underline-offset-4 hover:underline"
                state={{ credentials }}
                to="/application/submit"
              >
                Continue to admission application
              </Link>
            </AlertDescription>
          </Alert>
        ) : null}
        <div className="flex flex-wrap gap-3">
          <Link className="text-sm font-medium text-teal-800 underline-offset-4 hover:underline" to="/application/update">Update your inquiry details</Link>
        </div>
        <section className="grid gap-1 border-t border-slate-200 pt-4 text-sm">
          <h2 className="font-semibold">Need more information or have a question?</h2>
          <p>Please contact our administrative team:</p>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <a className="font-semibold text-teal-800 hover:text-teal-950" href="tel:+918967558216">+91 8967558216</a>
            <a className="font-semibold text-teal-800 hover:text-teal-950" href="mailto:rpsschoolroh@gmail.com">rpsschoolroh@gmail.com</a>
          </div>
        </section>
      </CardContent>
    </Card>
  )
}

type AdmissionWorkflowStep = 'application' | 'tracking'

const admissionWorkflowSteps = [
  {
    key: 'tracking',
    label: 'Check inquiry status',
    description: 'View inquiry and document updates',
    to: '/application/status',
    Icon: Search,
  },
  {
    key: 'application',
    label: 'Submit admission application',
    description: 'Complete an eligible application',
    to: '/application/submit',
    Icon: FileText,
  },
] as const

function AdmissionWorkflowSurface({ children }: { children: ReactNode }) {
  return (
    <div className="admission-inquiry-page relative isolate grid gap-6">
      <div aria-hidden="true" className="admission-inquiry-doodles pointer-events-none absolute inset-0 z-0 overflow-hidden">
        <Pencil className="admission-doodle admission-doodle-pencil absolute left-2 top-12 hidden size-8 text-amber-500 sm:block" />
        <Sparkles className="admission-doodle admission-doodle-sparkle absolute right-4 top-20 size-7 text-sky-500" />
        <BookOpen className="admission-doodle admission-doodle-book absolute bottom-[34%] left-5 hidden size-10 text-emerald-600 sm:block" />
        <Sparkles className="admission-doodle admission-doodle-star absolute bottom-8 right-7 size-8 text-amber-500" />
      </div>
      <div className="relative z-10 grid gap-6">{children}</div>
    </div>
  )
}

function AdmissionWorkflowHero({
  currentStep,
  title,
  description,
}: {
  currentStep: AdmissionWorkflowStep
  title: string
  description: string
}) {
  const HeadingIcon = currentStep === 'application' ? FileText : Search

  return (
    <section className="animate-enter grid gap-5">
      <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
        <div className="min-w-0">
          <p className="mb-2.5 inline-flex items-center gap-2 rounded-full border border-sky-200/80 bg-white/85 px-3 py-1 text-xs font-semibold text-sky-700 shadow-sm backdrop-blur-sm">
            <span aria-hidden="true" className="size-2 rounded-full bg-emerald-500 motion-safe:animate-ping" />
            Live Admission &amp; Document Tracker
          </p>
          <div className="flex items-center gap-3">
            <span className="admissions-workflow-icon flex size-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-sky-400 to-emerald-400 text-white shadow-md shadow-sky-500/20">
              <HeadingIcon aria-hidden="true" size={24} strokeWidth={2.3} />
            </span>
            <h1 className="font-heading text-2xl font-bold leading-tight tracking-tight text-slate-950 sm:text-3xl">
              {title}
            </h1>
          </div>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
            {description}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3.5 self-start rounded-2xl border border-amber-200/80 bg-white/90 px-4 py-3 shadow-md backdrop-blur-md md:self-auto">
          <div className="relative flex size-16 shrink-0 items-center justify-center">
            <span aria-hidden="true" className="absolute right-1 top-1 size-7 rounded-full bg-amber-300/50 motion-safe:animate-pulse" />
            <SchoolScene className="school-scene-float relative z-10 w-16 drop-shadow-md" />
          </div>
          <div className="text-xs">
            <span className="block text-sm font-bold text-slate-950">Admissions Desk</span>
            <span className="mt-0.5 inline-flex items-center gap-1 font-semibold text-emerald-700">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-500" />
              Academic Session 2026–27
            </span>
          </div>
        </div>
      </div>
      <nav aria-label="Admission services" className="grid gap-3 sm:grid-cols-2">
        {admissionWorkflowSteps.map(({ key, label, description: linkDescription, to, Icon }) => {
          const isCurrent = currentStep === key
          return (
            <Link
              aria-label={label}
              aria-current={isCurrent ? 'page' : undefined}
              className={`group flex min-w-0 items-center gap-3 rounded-2xl border px-4 py-3 text-left shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
                isCurrent
                  ? 'border-emerald-200 bg-gradient-to-r from-emerald-50 via-white to-sky-50 shadow-md'
                  : 'border-white/80 bg-white/85 hover:border-sky-200'
              }`}
              key={key}
              to={to}
            >
              <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-sky-400 to-emerald-400 text-white shadow-sm transition-transform group-hover:scale-105 ${
                isCurrent ? 'admissions-workflow-icon' : ''
              }`}>
                <Icon aria-hidden="true" size={19} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-slate-900">{label}</span>
                <span className="mt-0.5 block text-xs text-slate-600">{linkDescription}</span>
                <span className="mt-1 block font-mono text-[0.68rem] text-slate-500">{to}</span>
              </span>
              <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1" />
            </Link>
          )
        })}
      </nav>
    </section>
  )
}

function AdmissionWorkflowAside({ context }: { context: 'application' | 'tracking' }) {
  const isApplication = context === 'application'
  const guidance = isApplication
    ? [
      'Have your inquiry code and parent verification details ready.',
      'The application opens after the school records an interview pass.',
      'Prepare the progress report, transfer certificate, and Aadhaar documents.',
    ]
    : [
      'Use the inquiry code, parent email, and mobile number from your submission.',
      'Your timeline includes updates recorded by the school.',
      'Refresh the status page to check for the latest update.',
    ]

  return (
    <aside aria-label={isApplication ? 'Admission application guidance' : 'Status tracking guidance'} className="grid gap-4">
      <Card className="h-full admissions-workflow-note">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-slate-950">
            <span className="flex size-9 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
              <ShieldCheck aria-hidden="true" size={19} />
            </span>
            <h2 className="font-heading text-base font-semibold">
              {isApplication ? 'Before you begin' : 'What you will need'}
            </h2>
          </CardTitle>
          <CardDescription>
            {isApplication
              ? 'A quick checklist to make your application easier.'
              : 'Your details help us show the right inquiry.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-3 text-sm leading-5 text-slate-700">
            {guidance.map((item) => (
              <li className="flex items-start gap-2.5" key={item}>
                <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-emerald-700" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </aside>
  )
}

function AdmissionWorkflowContact() {
  return (
    <Card className="admissions-workflow-contact">
      <CardContent className="flex flex-col gap-4 pt-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
            <GraduationCap aria-hidden="true" size={21} />
          </div>
          <div>
            <h2 className="font-heading text-base font-semibold text-slate-950">Need a hand?</h2>
            <p className="mt-1 text-sm leading-5 text-slate-600">
              The RPS School Roh office can help with admission questions.
            </p>
          </div>
        </div>
        <Link
          className="inline-flex w-fit items-center gap-2 text-sm font-semibold text-teal-900 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          to="/school/contact"
        >
          Contact the school office <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </CardContent>
    </Card>
  )
}

const admissionStatusMilestones = [
  { key: 'PENDING', label: 'Submitted', icon: '📝' },
  { key: 'UNDER_REVIEW', label: 'Under Review', icon: '🔎' },
  { key: 'PROCESSING', label: 'Processing', icon: '⚙️' },
  { key: 'INTERVIEW_SCHEDULED', label: 'Interview', icon: '🗓️' },
  { key: 'INTERVIEW_PASS', label: 'Passed', icon: '🏆' },
] as const

const admissionMilestoneIndexByStatus: Record<string, number> = {
  PENDING: 0,
  UNDER_REVIEW: 1,
  PROCESSING: 2,
  INTERVIEW_SCHEDULED: 3,
  INTERVIEW_FAIL: 3,
  INTERVIEW_PASS: 4,
  DOCUMENT_PENDING: 4,
  DOCUMENT_VERIFICATION: 4,
  ADMISSION_SUCCESS: 4,
}

function getAdmissionMilestoneIndex(status: PublicInquiryStatus) {
  const statuses = [status.status, ...status.status_timeline.map((entry) => entry.to_status)]
  return Math.max(-1, ...statuses.map((value) => admissionMilestoneIndexByStatus[value] ?? -1))
}

function formatRequestedClass(className: string) {
  const normalized = className.trim()
  if (!normalized) return 'Class not specified'
  return /^(class|grade)\b/i.test(normalized) ? normalized : `Class ${normalized}`
}

export function PublicInquiryStatusPage() {
  const location = useLocation()
  const initialCode = (location.state as { inquiryCode?: string } | null)?.inquiryCode ?? ''
  const [credentials, setCredentials] = useState<Credentials | null>(null)
  const statusMutation = useMutation({
    mutationFn: (credentials: Credentials) => admissionsApi.public.getInquiryStatus(
      credentials.inquiry_code,
      credentials.email,
      credentials.parent_mobile,
    ),
  })
  const error = statusMutation.error ? toApiError(statusMutation.error) : null

  return (
    <AdmissionWorkflowSurface>
      <AdmissionWorkflowHero
        currentStep="tracking"
        description="Use the inquiry code and parent details from your confirmation to see interview, document, and admission updates."
        title="Check inquiry status"
      />
      <div className="grid items-stretch gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(17rem,0.7fr)]">
        <div className="grid gap-5">
          {error ? <ErrorState title="Could not verify inquiry" description={error.message} /> : null}
          <Card className="h-full admissions-workflow-card admission-inquiry-card">
            <CardHeader>
              <p className="admission-inquiry-eyebrow w-fit">SECURE STATUS CHECK</p>
              <CardTitle className="text-xl text-slate-950">Verify your inquiry</CardTitle>
              <CardDescription>
                Enter the same parent email and mobile number that were provided with the inquiry.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <InquiryCredentialsForm
                buttonLabel="Check status"
                isPending={statusMutation.isPending}
                initialInquiryCode={initialCode}
                onSubmit={(submittedCredentials) => {
                  setCredentials(submittedCredentials)
                  statusMutation.mutate(submittedCredentials)
                }}
              />
            </CardContent>
          </Card>
        </div>
        <AdmissionWorkflowAside context="tracking" />
      </div>
      {statusMutation.data && credentials ? (
        <InquiryProgress
          credentials={credentials}
          isRefreshing={statusMutation.isPending}
          onRefresh={() => statusMutation.mutate(credentials)}
          status={statusMutation.data}
        />
      ) : null}
      <AdmissionWorkflowContact />
    </AdmissionWorkflowSurface>
  )
}

const inquiryUpdateSchema = credentialsSchema.extend({
  first_name: z.string().trim().max(100).refine((value) => !value || personNamePattern.test(value), personNameValidationMessage).optional(),
  middle_name: z.string().trim().max(100).refine((value) => !value || personNamePattern.test(value), personNameValidationMessage).optional(),
  last_name: z.string().trim().max(100).refine((value) => !value || personNamePattern.test(value), personNameValidationMessage).optional(),
  gender: z.enum(['', 'male', 'female', 'other']),
  father_name: z.string().trim().max(200).refine((value) => !value || personNamePattern.test(value), personNameValidationMessage).optional(),
  date_of_birth: z.union([z.literal(''), z.iso.date()]),
  student_mobile: z.string().trim().refine((value) => !value || tenDigitPhonePattern.test(value), tenDigitPhoneValidationMessage).optional(),
  address: z.string().optional(),
  last_school: z.string().trim().max(255).optional(),
  current_class: z.string().trim().max(100).optional(),
  admission_for_class: z.string().trim().max(100).optional(),
  last_school_percentage: z.union([z.literal(''), z.coerce.number().min(0).max(100)]),
}).refine(
  (values) => [
    values.first_name, values.middle_name, values.last_name, values.gender, values.father_name,
    values.date_of_birth, values.student_mobile, values.address, values.last_school, values.current_class,
    values.admission_for_class, values.last_school_percentage,
  ].some((value) => value !== undefined && value !== ''),
  { message: 'Enter at least one inquiry detail to update.', path: ['first_name'] },
)

type InquiryUpdateInput = z.input<typeof inquiryUpdateSchema>
type InquiryUpdateValues = z.output<typeof inquiryUpdateSchema>

const inquiryUpdateFieldLabels: { key: keyof InquiryUpdateValues; label: string }[] = [
  { key: 'first_name', label: 'Student first name' },
  { key: 'middle_name', label: 'Student middle name' },
  { key: 'last_name', label: 'Student last name' },
  { key: 'gender', label: 'Gender' },
  { key: 'father_name', label: 'Parent or guardian name' },
  { key: 'date_of_birth', label: 'Date of birth' },
  { key: 'student_mobile', label: 'Student mobile' },
  { key: 'address', label: 'Residential address' },
  { key: 'last_school', label: 'Last school attended' },
  { key: 'current_class', label: 'Current class or grade' },
  { key: 'admission_for_class', label: 'Requested class or grade' },
  { key: 'last_school_percentage', label: 'Last-school percentage' },
]

const blankUpdateValues: InquiryUpdateInput = {
  inquiry_code: '',
  email: '',
  parent_mobile: '',
  first_name: '',
  middle_name: '',
  last_name: '',
  gender: '',
  father_name: '',
  date_of_birth: '',
  student_mobile: '',
  address: '',
  last_school: '',
  current_class: '',
  admission_for_class: '',
  last_school_percentage: '',
}

export function PublicInquiryUpdatePage() {
  const form = useForm<InquiryUpdateInput, unknown, InquiryUpdateValues>({
    resolver: zodResolver(inquiryUpdateSchema),
    defaultValues: blankUpdateValues,
  })
  const mutation = useMutation({
    mutationFn: (values: InquiryUpdateValues) => admissionsApi.public.updateInquiry({
      inquiry_code: values.inquiry_code,
      email: values.email,
      parent_mobile: values.parent_mobile,
      ...(values.first_name ? { first_name: values.first_name } : {}),
      ...(values.middle_name ? { middle_name: values.middle_name } : {}),
      ...(values.last_name ? { last_name: values.last_name } : {}),
      ...(values.gender !== '' ? { gender: values.gender } : {}),
      ...(values.father_name ? { father_name: values.father_name } : {}),
      ...(values.date_of_birth ? { date_of_birth: values.date_of_birth } : {}),
      ...(values.student_mobile ? { student_mobile: values.student_mobile } : {}),
      ...(values.address ? { address: values.address } : {}),
      ...(values.last_school ? { last_school: values.last_school } : {}),
      ...(values.current_class ? { current_class: values.current_class } : {}),
      ...(values.admission_for_class ? { admission_for_class: values.admission_for_class } : {}),
      ...(values.last_school_percentage !== '' ? { last_school_percentage: values.last_school_percentage } : {}),
    }),
    onSuccess: () => form.reset(blankUpdateValues),
  })
  const error = mutation.error ? toApiError(mutation.error) : null
  const updatedFields = inquiryUpdateFieldLabels.filter(({ key }) => {
    const value = mutation.variables?.[key]
    return value !== undefined && value !== ''
  })

  return (
    <>
      {mutation.data ? (
        <section aria-labelledby="inquiry-update-confirmation-title" className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-lg shadow-emerald-950/5 sm:p-8">
          <span className="flex size-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 aria-hidden="true" size={26} />
          </span>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-slate-950" id="inquiry-update-confirmation-title">
            Inquiry details updated
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Your requested changes have been submitted successfully. The inquiry is currently <span className="font-semibold text-slate-900">{mutation.data.status}</span>.
          </p>
          <div className="mt-6 rounded-xl border border-teal-200 bg-teal-50 p-4 sm:p-5">
            <p className="text-sm font-semibold text-teal-950">Inquiry ID</p>
            <p className="mt-1 break-all font-mono text-2xl font-bold tracking-wide text-teal-900 sm:text-3xl">
              {mutation.data.inquiry_code}
            </p>
            <p className="mt-2 text-sm leading-6 text-teal-900">
              Keep this ID with your parent email and mobile number to check your status or request permitted updates.
            </p>
          </div>
          <div className="mt-5">
            <h2 className="text-sm font-semibold text-slate-900">Details submitted for update</h2>
            <ul className="mt-2 flex flex-wrap gap-2">
              {updatedFields.map(({ key, label }) => (
                <li className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700" key={key}>
                  {label}
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              className="inline-flex h-9 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/80 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              state={{ inquiryCode: mutation.data.inquiry_code }}
              to="/application/status"
            >
              Check your status
            </Link>
            <Link
              className="inline-flex h-9 items-center justify-center rounded-lg border border-border bg-background px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              to="/apply"
            >
              Apply new inquiry
            </Link>
          </div>
          <div className="mt-7 border-t border-slate-200 pt-5">
            <p className="text-sm font-semibold text-slate-900">Need assistance?</p>
            <p className="mt-1 text-sm leading-6 text-slate-600">For further information, please contact our administrative team.</p>
            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
              <a className="inline-flex items-center gap-2 text-sm font-semibold text-teal-800 hover:text-teal-950" href="tel:+918967558216">
                <Phone aria-hidden="true" className="size-4" />
                +91 8967558216
              </a>
              <a className="inline-flex items-center gap-2 text-sm font-semibold text-teal-800 hover:text-teal-950" href="mailto:rpsschoolroh@gmail.com">
                <Mail aria-hidden="true" className="size-4" />
                rpsschoolroh@gmail.com
              </a>
            </div>
          </div>
        </section>
      ) : (
      <>
      <PageHeader title="Update inquiry details" description="Verify your identity and submit the details you would like to update. Updates are permitted only while the inquiry is in an eligible workflow status." />
      {error ? <ErrorState title="Inquiry update failed" description={error.message} /> : null}
      <Card>
        <CardHeader>
          <CardTitle>Verify and provide changes</CardTitle>
          <CardDescription>Leave fields blank if they should remain unchanged. The parent email and phone are verification credentials and cannot be changed here.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="grid gap-4 sm:grid-cols-2" noValidate onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
            <div className="grid gap-4 sm:col-span-2 sm:grid-cols-3">
              <FormField error={form.formState.errors.inquiry_code?.message} label="Inquiry code" required>
                {({ id, describedBy }) => <Input id={id} aria-describedby={describedBy} {...form.register('inquiry_code')} />}
              </FormField>
              <FormField error={form.formState.errors.email?.message} label="Parent email" required>
                {({ id, describedBy }) => <Input id={id} type="email" aria-describedby={describedBy} {...form.register('email')} />}
              </FormField>
              <FormField error={form.formState.errors.parent_mobile?.message} label="Parent mobile" required>
                {({ id, describedBy }) => <Input id={id} type="tel" aria-describedby={describedBy} {...form.register('parent_mobile')} />}
              </FormField>
            </div>
            <FormField error={form.formState.errors.first_name?.message} label="Student first name">
              {({ id, describedBy }) => <Input id={id} aria-describedby={describedBy} {...form.register('first_name')} />}
            </FormField>
            <FormField error={form.formState.errors.middle_name?.message} label="Student middle name">
              {({ id, describedBy }) => <Input id={id} aria-describedby={describedBy} {...form.register('middle_name')} />}
            </FormField>
            <FormField error={form.formState.errors.last_name?.message} label="Student last name">
              {({ id, describedBy }) => <Input id={id} aria-describedby={describedBy} {...form.register('last_name')} />}
            </FormField>
            <FormField error={form.formState.errors.gender?.message} label="Gender">
              {({ id, describedBy }) => (
                <select id={id} aria-describedby={describedBy} className="h-10 rounded-lg border border-input bg-white px-3 text-sm" {...form.register('gender')}>
                  <option value="">No change</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option>
                </select>
              )}
            </FormField>
            <FormField error={form.formState.errors.father_name?.message} label="Parent or guardian name">
              {({ id, describedBy }) => <Input id={id} aria-describedby={describedBy} {...form.register('father_name')} />}
            </FormField>
            <FormField error={form.formState.errors.date_of_birth?.message} label="Date of birth">
              {({ id, describedBy }) => <Input id={id} type="date" aria-describedby={describedBy} {...form.register('date_of_birth')} />}
            </FormField>
            <FormField error={form.formState.errors.student_mobile?.message} label="Student mobile">
              {({ id, describedBy }) => <Input id={id} type="tel" aria-describedby={describedBy} {...form.register('student_mobile')} />}
            </FormField>
            <FormField error={form.formState.errors.address?.message} label="Residential address">
              {({ id, describedBy }) => <Input id={id} aria-describedby={describedBy} {...form.register('address')} />}
            </FormField>
            <FormField error={form.formState.errors.last_school?.message} label="Last school attended">
              {({ id, describedBy }) => <Input id={id} aria-describedby={describedBy} {...form.register('last_school')} />}
            </FormField>
            <FormField error={form.formState.errors.current_class?.message} label="Current class or grade">
              {({ id, describedBy }) => <Input id={id} aria-describedby={describedBy} {...form.register('current_class')} />}
            </FormField>
            <FormField error={form.formState.errors.admission_for_class?.message} label="Requested class or grade">
              {({ id, describedBy }) => <Input id={id} aria-describedby={describedBy} {...form.register('admission_for_class')} />}
            </FormField>
            <FormField error={form.formState.errors.last_school_percentage?.message} label="Last-school percentage">
              {({ id, describedBy }) => <Input id={id} type="number" min="0" max="100" step="0.01" aria-describedby={describedBy} {...form.register('last_school_percentage')} />}
            </FormField>
            <p className="text-xs text-slate-500 sm:col-span-2">Email and parent mobile are used only to verify your authority. Contact the school office if either needs correction.</p>
            <div className="sm:col-span-2">
              <Button disabled={mutation.isPending} type="submit">{mutation.isPending ? 'Saving changes…' : 'Update inquiry'}</Button>
            </div>
          </form>
        </CardContent>
      </Card>
      </>
      )}
    </>
  )
}

const admissionDetailsSchema = z.object({
  permanent_address: z.string().max(2000).optional(),
  student_aadhaar: z.string().regex(/^\d{12}$/, 'Enter the 12-digit student Aadhaar number.'),
  parent_aadhaar: z.string().regex(/^\d{12}$/, 'Enter the 12-digit parent Aadhaar number.'),
  last_school_marks: z.string()
    .regex(/^\d+(\.\d{1,2})?$/, 'Enter valid previous-school marks.')
    .refine((value) => Number(value) <= 999999.99, 'Marks are too high.'),
  last_school_percentage: z.string()
    .regex(/^\d+(\.\d{1,2})?$/, 'Enter a valid percentage.')
    .refine((value) => Number(value) <= 100, 'Percentage must be between 0 and 100.'),
  last_school_id_or_roll_number: z.string().trim().min(1, 'Enter the previous-school ID or roll number.').max(100),
})

type AdmissionDetails = z.infer<typeof admissionDetailsSchema>

function classGradeNumber(className: string) {
  const normalized = className.trim()
  if (/^\d{1,2}$/.test(normalized)) {
    const grade = Number(normalized)
    return grade >= 1 && grade <= 12 ? grade : null
  }
  const match = className.match(/(?:grade|class)\s*(\d{1,2})|(\d{1,2})(?:st|nd|rd|th)?\s*(?:grade|class)/i)
  const grade = Number(match?.[1] ?? match?.[2])
  return Number.isInteger(grade) && grade >= 1 && grade <= 12 ? grade : null
}

export function PublicAdmissionSubmissionPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const autoVerifyStarted = useRef(false)
  const initialCredentials = useMemo(() => {
    const state = location.state as { credentials?: unknown } | null
    const parsed = credentialsSchema.safeParse(state?.credentials)
    return parsed.success ? parsed.data : null
  }, [location.state])
  const [verificationPanelOpen, setVerificationPanelOpen] = useState(!initialCredentials)
  const [showApplicationSuccess, setShowApplicationSuccess] = useState(false)
  const [verifiedInquiry, setVerifiedInquiry] = useState<{
    credentials: Credentials
    status: PublicInquiryStatus
  } | null>(null)
  const [availableClasses, setAvailableClasses] = useState<
    Awaited<ReturnType<typeof admissionsApi.public.listAdmissionClasses>> | null
  >(null)
  const [classesLoading, setClassesLoading] = useState(false)
  const [classesError, setClassesError] = useState<string | null>(null)
  const [documentFiles, setDocumentFiles] = useState<Partial<Record<DocumentType, File>>>({})
  const [failedDocuments, setFailedDocuments] = useState<DocumentType[]>([])
  const [uploadedDocuments, setUploadedDocuments] = useState<DocumentType[]>([])
  const [documentErrors, setDocumentErrors] = useState<Partial<Record<DocumentType, string>>>({})
  const loadAdmissionClasses = async (requestedClass: string) => {
    setClassesLoading(true)
    setClassesError(null)
    try {
      const classes = await admissionsApi.public.listAdmissionClasses()
      setAvailableClasses(classes)
      const requestedGrade = classGradeNumber(requestedClass)
      const matchingClass = classes
        .filter((schoolClass) => requestedGrade !== null
          ? classGradeNumber(schoolClass.name) === requestedGrade
          : schoolClass.name.trim().toLocaleLowerCase() === requestedClass.trim().toLocaleLowerCase())
        .sort((left, right) => right.academic_year.localeCompare(left.academic_year))[0]
      if (!matchingClass) {
        setClassesError(`No active class is available for ${requestedClass}. Please contact the school administration.`)
      }
    } catch (error) {
      setClassesError(toApiError(error).message)
    } finally {
      setClassesLoading(false)
    }
  }
  const credentialsForm = useForm<Credentials>({
    resolver: zodResolver(credentialsSchema),
    defaultValues: {
      inquiry_code: '',
      email: '',
      parent_mobile: '',
    },
  })
  const detailsForm = useForm<AdmissionDetails>({
    resolver: zodResolver(admissionDetailsSchema),
    defaultValues: {
      permanent_address: '',
      student_aadhaar: '',
      parent_aadhaar: '',
      last_school_marks: '',
      last_school_percentage: '',
      last_school_id_or_roll_number: '',
    },
  })
  const verifyMutation = useMutation({
    mutationFn: (credentials: Credentials) => admissionsApi.public.getInquiryStatus(
      credentials.inquiry_code,
      credentials.email,
      credentials.parent_mobile,
    ),
    onSuccess: (status, credentials) => {
      setVerifiedInquiry({ credentials, status })
      setVerificationPanelOpen(false)
      if (status.status === 'INTERVIEW_PASS' && !status.admission) {
        void loadAdmissionClasses(status.admission_for_class)
      }
    },
    onError: () => setVerificationPanelOpen(true),
  })
  useEffect(() => {
    if (!initialCredentials || autoVerifyStarted.current) return
    autoVerifyStarted.current = true
    credentialsForm.reset(initialCredentials)
    verifyMutation.mutate(initialCredentials)
    navigate(location.pathname, { replace: true, state: null })
  }, [credentialsForm, initialCredentials, location.pathname, navigate, verifyMutation])
  const mutation = useMutation({
    mutationFn: async (values: AdmissionDetails) => {
      if (!verifiedInquiry || !selectedClass) {
        throw new Error('The requested class is unavailable. Please contact the school administration.')
      }
      const missing = requiredAdmissionDocuments.filter((type) => !documentFiles[type])
      if (missing.length) {
        throw new Error(`Select all required documents before submitting: ${missing.map((type) => documentLabels[type]).join(', ')}.`)
      }
      const documentsToUpload = submissionDocumentTypes.filter((type) => (
        requiredAdmissionDocuments.includes(type) || Boolean(documentFiles[type])
      ))
      const admission = await admissionsApi.public.submitAdmission({
        ...verifiedInquiry.credentials,
        class_id: selectedClass.id,
        academic_year: selectedClass.academic_year,
        permanent_address: values.permanent_address || undefined,
        student_aadhaar: values.student_aadhaar,
        parent_aadhaar: values.parent_aadhaar,
        last_school_marks: Number(values.last_school_marks),
        last_school_percentage: Number(values.last_school_percentage),
        last_school_id_or_roll_number: values.last_school_id_or_roll_number,
      })
      return {
        admission,
        ...await uploadSelectedDocuments(documentsToUpload, verifiedInquiry.credentials),
      }
    },
    onSuccess: (result) => {
      setShowApplicationSuccess(true)
      setFailedDocuments(result.failed)
      setUploadedDocuments(result.uploaded)
      setDocumentErrors(result.errors)
      detailsForm.reset({
        permanent_address: '',
        student_aadhaar: '',
        parent_aadhaar: '',
        last_school_marks: '',
        last_school_percentage: '',
        last_school_id_or_roll_number: '',
      })
      setDocumentFiles((current) => {
        const remaining = { ...current }
        result.uploaded.forEach((type) => delete remaining[type])
        return remaining
      })
    },
  })
  const retryUploadMutation = useMutation({
    mutationFn: async (types: DocumentType[]) => {
      if (!verifiedInquiry) throw new Error('Verify your inquiry before uploading documents.')
      return uploadSelectedDocuments(types, verifiedInquiry.credentials)
    },
    onSuccess: (result) => {
      setFailedDocuments(result.failed)
      setUploadedDocuments((current) => [...new Set([...current, ...result.uploaded])])
      setDocumentErrors(result.errors)
    },
  })
  async function uploadSelectedDocuments(types: DocumentType[], credentials: Credentials) {
    const uploaded: DocumentType[] = []
    const failed: DocumentType[] = []
    const errors: Partial<Record<DocumentType, string>> = {}
    for (const type of types) {
      const file = documentFiles[type]
      if (!file) {
        failed.push(type)
        errors[type] = 'Choose a file to retry this upload.'
        continue
      }
      try {
        await admissionsApi.public.uploadAdmissionDocument(credentials, type, file)
        uploaded.push(type)
      } catch (error) {
        failed.push(type)
        errors[type] = toApiError(error).message
      }
    }
    return { uploaded, failed, errors }
  }
  const verifyError = verifyMutation.error ? toApiError(verifyMutation.error) : null
  const submissionError = mutation.error ? toApiError(mutation.error) : null
  const requestedGrade = verifiedInquiry ? classGradeNumber(verifiedInquiry.status.admission_for_class) : null
  const selectedClass = (availableClasses ?? [])
    .filter((item) => requestedGrade !== null
      ? classGradeNumber(item.name) === requestedGrade
      : item.name.trim().toLocaleLowerCase() === verifiedInquiry?.status.admission_for_class.trim().toLocaleLowerCase())
    .sort((left, right) => right.academic_year.localeCompare(left.academic_year))[0]
  const canSubmitAdmission = verifiedInquiry?.status.status === 'INTERVIEW_PASS'
    && !verifiedInquiry.status.admission
  const enrollmentConfirmed = verifiedInquiry?.status.status === 'ADMISSION_SUCCESS'
  const requiredDocumentsSelected = requiredAdmissionDocuments
    .filter((type) => Boolean(documentFiles[type])).length
  const handleDocumentSelection = (type: DocumentType, file?: File) => {
    if (!file) return
    const accepted = ['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)
      || /\.(pdf|jpe?g|png)$/i.test(file.name)
    if (!accepted) {
      setDocumentErrors((current) => ({ ...current, [type]: 'Only PDF, JPG, JPEG, or PNG files are allowed.' }))
      return
    }
    setDocumentFiles((current) => ({ ...current, [type]: file }))
    setDocumentErrors((current) => {
      const next = { ...current }
      delete next[type]
      return next
    })
  }
  const clearDocumentFile = (type: DocumentType) => {
    setDocumentFiles((current) => {
      const next = { ...current }
      delete next[type]
      return next
    })
    setDocumentErrors((current) => {
      const next = { ...current }
      delete next[type]
      return next
    })
  }
  const resetVerification = () => {
    setVerifiedInquiry(null)
    setVerificationPanelOpen(true)
    setShowApplicationSuccess(false)
    verifyMutation.reset()
    setAvailableClasses(null)
    setClassesError(null)
    mutation.reset()
    retryUploadMutation.reset()
    detailsForm.reset({
      permanent_address: '',
      student_aadhaar: '',
      parent_aadhaar: '',
      last_school_marks: '',
      last_school_percentage: '',
      last_school_id_or_roll_number: '',
    })
    setDocumentFiles({})
    setFailedDocuments([])
    setUploadedDocuments([])
    setDocumentErrors({})
  }

  return (
    <AdmissionWorkflowSurface>
      <nav aria-label="Admission application routes" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/80 bg-white/75 p-2 shadow-sm backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-1.5 rounded-full border border-slate-200/80 bg-slate-100/90 p-1">
          <Link
            aria-label="Submit admission application"
            aria-current="page"
            className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm"
            to="/application/submit"
          >
            <span aria-hidden="true">📄</span>
            <span>/application/submit</span>
          </Link>
          <Link
            aria-label="Check inquiry status"
            className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:text-slate-950"
            to="/application/status"
          >
            <span aria-hidden="true">🔍</span>
            <span>/application/status</span>
          </Link>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full bg-emerald-950/90 px-3 py-1.5 text-xs font-semibold text-emerald-300">
          <span aria-hidden="true" className="size-2 rounded-full bg-emerald-400 motion-safe:animate-pulse" />
          Admissions 2026–27
        </span>
      </nav>

      <section className="grid gap-5">
        <div className="flex items-start gap-3.5">
          <div className="mt-0.5 flex size-11 shrink-0 items-center justify-center rounded-2xl border border-emerald-200 bg-white text-emerald-700 shadow-sm">
            <FileText aria-hidden="true" size={21} />
          </div>
          <div>
            <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
              Submit admission application
            </h1>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600">
              First verify your inquiry. After verification, the application details and document uploads appear when the inquiry is eligible (interview passed).
            </p>
          </div>
        </div>

        <div className="admission-submit-banner relative flex flex-col items-center justify-between gap-5 overflow-hidden rounded-3xl border border-teal-700/40 bg-gradient-to-r from-slate-950 via-[#102946] to-[#0e3b46] p-5 text-white shadow-lg sm:flex-row sm:p-6">
          <div className="relative z-10 space-y-2 text-center sm:text-left">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-300">
              <span aria-hidden="true">🎓</span>
              <span>Application &amp; Document Desk</span>
            </div>
            <h2 className="font-heading text-lg font-bold text-white sm:text-xl">
              {enrollmentConfirmed
                ? 'Enrollment confirmed!'
                : canSubmitAdmission
                  ? 'Eligible for Full Enrollment Application!'
                  : 'Your admission application journey'}
            </h2>
            <p className="max-w-xl text-xs leading-relaxed text-sky-100/90 sm:text-sm">
              {enrollmentConfirmed ? (
                <>Your admission is complete. You can view your student ID and enrollment details below.</>
              ) : canSubmitAdmission ? (
                <>Your interview status is <strong className="text-emerald-300">INTERVIEW_PASS</strong>. Complete your academic record, Aadhaar details, and upload required school certificates below.</>
              ) : (
                <>Verify your inquiry to check eligibility. Once the school records an interview pass, you can complete your academic record, Aadhaar details, and required school certificates here.</>
              )}
            </p>
          </div>
          <svg aria-hidden="true" className="admission-submit-mascot relative z-10 h-28 w-36 shrink-0 sm:h-32 sm:w-44" fill="none" viewBox="0 0 180 130">
            <rect x="18" y="88" width="76" height="16" rx="5" fill="#34d399" stroke="#0b1528" strokeWidth="2.5" />
            <rect x="24" y="72" width="68" height="16" rx="5" fill="#fbbf24" stroke="#0b1528" strokeWidth="2.5" />
            <rect x="20" y="56" width="72" height="16" rx="5" fill="#38bdf8" stroke="#0b1528" strokeWidth="2.5" />
            <circle cx="56" cy="36" r="14" fill="#10b981" stroke="#fff" strokeWidth="2.5" />
            <path d="M50 36L54.5 40.5L63 32" stroke="#fff" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.8" />
            <g className="admission-submit-owl">
              <ellipse cx="134" cy="76" rx="26" ry="30" fill="#f59e0b" stroke="#0b1528" strokeWidth="2.5" />
              <ellipse cx="134" cy="82" rx="17" ry="19" fill="#fef3c7" />
              <polygon points="114,50 120,58 111,60" fill="#d97706" stroke="#0b1528" strokeWidth="2" />
              <polygon points="154,50 148,58 157,60" fill="#d97706" stroke="#0b1528" strokeWidth="2" />
              <circle cx="125" cy="68" r="7.5" fill="#fff" stroke="#0b1528" strokeWidth="2.2" />
              <circle cx="143" cy="68" r="7.5" fill="#fff" stroke="#0b1528" strokeWidth="2.2" />
              <circle cx="125" cy="68" r="3" fill="#0b1528" />
              <circle cx="143" cy="68" r="3" fill="#0b1528" />
              <line x1="132.5" y1="68" x2="135.5" y2="68" stroke="#0b1528" strokeWidth="2" />
              <polygon points="134,71 130,77 138,77" fill="#f97316" stroke="#0b1528" strokeWidth="1.8" />
            </g>
          </svg>
        </div>
      </section>

      <Card className="admission-submit-card overflow-hidden rounded-3xl border border-white bg-white/95 shadow-[0_20px_50px_-18px_rgba(11,21,40,0.12)] backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-100/80 bg-gradient-to-r from-emerald-50 via-teal-50/70 to-sky-50 px-6 py-4 sm:px-8">
          <div>
            <h2 className="font-heading text-lg font-bold text-slate-950">Admission application details</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
              {enrollmentConfirmed
                ? 'Your admission is confirmed. Check your enrollment details and student ID below.'
                : 'Step 1: enter the inquiry code, parent email, and mobile number from your inquiry confirmation. After verification, you can provide Aadhaar numbers, previous-school results and ID, and upload the required documents. Parents submit the documents; school staff review them.'}
            </p>
          </div>
          <Button
            className="shrink-0 rounded-full border border-emerald-200 bg-white text-xs font-bold text-emerald-800 shadow-sm hover:bg-emerald-50"
            disabled={!verifiedInquiry}
            onClick={resetVerification}
            type="button"
            variant="outline"
          >
            🔐 Verify / Switch Inquiry
          </Button>
        </div>

        {!verifiedInquiry || verificationPanelOpen ? (
          <div className="border-b border-amber-200/80 bg-amber-50/70 px-6 py-4 sm:px-8">
            {verifyError ? <ErrorState title="Inquiry verification failed" description={verifyError.message} /> : null}
            <form
              className="inquiry-credentials-form grid items-start gap-4 sm:grid-cols-3"
              noValidate
              onSubmit={credentialsForm.handleSubmit((submittedCredentials) => verifyMutation.mutate(submittedCredentials))}
            >
              <FormField error={credentialsForm.formState.errors.inquiry_code?.message} label="Inquiry Code" required>
                {({ id, describedBy }) => <Input id={id} autoComplete="off" placeholder="Enter your inquiry code" aria-describedby={describedBy} {...credentialsForm.register('inquiry_code')} />}
              </FormField>
              <FormField error={credentialsForm.formState.errors.email?.message} label="Parent Email" required>
                {({ id, describedBy }) => <Input id={id} type="email" autoComplete="email" placeholder="Enter parent email" aria-describedby={describedBy} {...credentialsForm.register('email')} />}
              </FormField>
              <FormField error={credentialsForm.formState.errors.parent_mobile?.message} label="Parent Mobile" required>
                {({ id, describedBy }) => <Input id={id} type="tel" autoComplete="tel" placeholder="Enter parent mobile number" aria-describedby={describedBy} {...credentialsForm.register('parent_mobile')} />}
              </FormField>
              <div className="flex justify-end sm:col-span-3">
                <Button className="rounded-full bg-slate-950 px-5 text-white shadow-md hover:bg-sky-800" disabled={verifyMutation.isPending} type="submit">
                  {verifyMutation.isPending ? 'Verifying inquiry…' : 'Confirm Inquiry Eligibility'}
                </Button>
              </div>
            </form>
          </div>
        ) : null}

        <CardContent className="grid gap-6 p-6 sm:p-8">
          {verifiedInquiry ? (
            <section className="grid gap-4 rounded-2xl border border-slate-200/90 bg-slate-50/60 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-heading text-sm font-bold text-slate-950 sm:text-base">
                    Inquiry {verifiedInquiry.status.inquiry_code}
                  </span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="text-xs text-slate-600">Current status:</span>
                  <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold tracking-wide ${
                    canSubmitAdmission
                      ? 'border-emerald-300 bg-emerald-100 text-emerald-800'
                      : 'border-amber-300 bg-amber-100 text-amber-900'
                  }`}>
                    {verifiedInquiry.status.status}
                  </span>
                </div>
                <div className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700">
                  Requested class: <span className="font-extrabold text-slate-950">{verifiedInquiry.status.admission_for_class}</span>
                </div>
              </div>
              <div className="grid gap-4 text-xs sm:grid-cols-3">
                <div>
                  <span className="block font-medium text-slate-400">Student name</span>
                  <span className="mt-0.5 block text-sm font-bold text-slate-800">{verifiedInquiry.status.student_name}</span>
                </div>
                <div>
                  <span className="block font-medium text-slate-400">Class</span>
                  <span className="mt-0.5 block text-sm font-bold text-slate-800">{verifiedInquiry.status.admission_for_class}</span>
                </div>
                <div>
                  <span className="block font-medium text-slate-400">Academic year</span>
                  <span className="mt-0.5 block text-xs font-semibold text-slate-700 sm:text-sm">Assigned by administration during enrollment</span>
                </div>
              </div>
              <p className="pt-1 text-[11px] text-slate-500">
                Class and academic year are based on your inquiry. Administration will assign the section and academic year during enrollment.
              </p>
            </section>
          ) : null}

          {verifiedInquiry?.status.admission ? (
            <>
              {enrollmentConfirmed ? (
                <Alert>
                  <AlertTitle>Enrollment confirmed</AlertTitle>
                  <AlertDescription>
                    {verifiedInquiry.status.admission.student_name ?? verifiedInquiry.status.student_name} has been enrolled
                    {verifiedInquiry.status.admission.class_name ? ` in ${verifiedInquiry.status.admission.class_name}` : ''}
                    {verifiedInquiry.status.admission.section ? `, Section ${verifiedInquiry.status.admission.section}` : ''}
                    {verifiedInquiry.status.admission.academic_year ? ` for ${verifiedInquiry.status.admission.academic_year}` : ''}.
                    {verifiedInquiry.status.admission.student_code
                      ? <> Student ID: <strong>{verifiedInquiry.status.admission.student_code}</strong>.</>
                      : null}
                    {verifiedInquiry.status.admission.roll_number
                      ? <> Roll number: <strong>{verifiedInquiry.status.admission.roll_number}</strong>.</>
                      : null}
                  </AlertDescription>
                </Alert>
              ) : (
                <Alert>
                  <AlertTitle>Your admission application is under review</AlertTitle>
                  <AlertDescription>
                    Your application has already been submitted. The school administration will update you shortly. For more information, contact administration at{' '}
                    <a className="font-semibold underline" href="tel:+918967558216">+91 8967558216</a>
                    {' '}or{' '}
                    <a className="font-semibold underline" href="mailto:rpsschoolroh@gmail.com">rpsschoolroh@gmail.com</a>.
                  </AlertDescription>
                </Alert>
              )}
              {verifiedInquiry.status.status !== 'ADMISSION_SUCCESS' ? (
                <PublicAdmissionDocumentUploads
                  credentials={verifiedInquiry.credentials}
                  documents={verifiedInquiry.status.admission.documents ?? []}
                  onUploaded={() => verifyMutation.mutate(verifiedInquiry.credentials)}
                />
              ) : null}
            </>
          ) : null}

          {verifiedInquiry && !verifiedInquiry.status.admission && !canSubmitAdmission ? (
            <Alert>
              <AlertTitle>Admission application is not ready yet</AlertTitle>
              <AlertDescription>
                The school must record an interview pass before an admission application can be submitted.
                {' '}Please check your inquiry status again after the school updates it.
              </AlertDescription>
            </Alert>
          ) : null}

          {verifiedInquiry && canSubmitAdmission && !mutation.data ? (
            <div className="grid gap-5">
              {classesLoading ? <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900" role="status">Loading available classes…</div> : null}
              {classesError ? (
                <ErrorState
                  description={classesError}
                  onRetry={() => void loadAdmissionClasses(verifiedInquiry.status.admission_for_class)}
                  title="Available classes could not be loaded"
                />
              ) : null}
              {availableClasses && !availableClasses.length ? (
                <Alert>
                  <AlertTitle>Applications are not open for any classes yet</AlertTitle>
                  <AlertDescription>Please contact the school office.</AlertDescription>
                </Alert>
              ) : null}
              {selectedClass ? (
                <>
                  <section aria-label="Admission class assignment" className="grid gap-4 rounded-2xl border border-slate-200/90 bg-white p-4 text-xs sm:grid-cols-3 sm:p-5">
                    <div>
                      <span className="block font-medium text-slate-400">Student name</span>
                      <strong className="mt-0.5 block text-sm text-slate-800">{verifiedInquiry.status.student_name}</strong>
                    </div>
                    <div>
                      <span className="block font-medium text-slate-400">Class</span>
                      <strong className="mt-0.5 block text-sm text-slate-800">{verifiedInquiry.status.admission_for_class}</strong>
                    </div>
                    <div>
                      <span className="block font-medium text-slate-400">Academic year</span>
                      <strong className="mt-0.5 block text-sm text-slate-700">Assigned by administration during enrollment</strong>
                    </div>
                    <p className="text-[11px] text-slate-500 sm:col-span-3">
                      Class and academic year are based on your inquiry. Administration will assign the section and academic year during enrollment.
                    </p>
                  </section>

                  <form
                    className="grid gap-6"
                    noValidate
                    onSubmit={detailsForm.handleSubmit((values) => mutation.mutate(values))}
                  >
                    <FormField label="Permanent address">
                      {({ id, describedBy }) => (
                        <textarea
                          className="admission-submit-input min-h-24 w-full rounded-2xl border border-slate-200 bg-slate-50/50 px-4 py-2.5 text-sm text-slate-800 placeholder:text-slate-400"
                          id={id}
                          placeholder="Enter full residential / permanent address including village/town, district, state, and PIN code..."
                          rows={3}
                          aria-describedby={describedBy}
                          {...detailsForm.register('permanent_address')}
                        />
                      )}
                    </FormField>

                    <div className="grid gap-5 md:grid-cols-2">
                      <FormField
                        description="Enter all 12 digits. The number is encrypted in storage; staff see only a masked value."
                        error={detailsForm.formState.errors.student_aadhaar?.message}
                        label="Student Aadhaar number"
                        required
                      >
                        {({ id, describedBy }) => <Input id={id} autoComplete="off" inputMode="numeric" maxLength={12} placeholder="12-digit Student Aadhaar" aria-describedby={describedBy} {...detailsForm.register('student_aadhaar')} />}
                      </FormField>
                      <FormField
                        description="Enter all 12 digits. The number is encrypted in storage; staff see only a masked value."
                        error={detailsForm.formState.errors.parent_aadhaar?.message}
                        label="Parent / guardian Aadhaar number"
                        required
                      >
                        {({ id, describedBy }) => <Input id={id} autoComplete="off" inputMode="numeric" maxLength={12} placeholder="12-digit Parent Aadhaar" aria-describedby={describedBy} {...detailsForm.register('parent_aadhaar')} />}
                      </FormField>
                    </div>

                    <div className="grid gap-5 md:grid-cols-2">
                      <FormField error={detailsForm.formState.errors.last_school_marks?.message} label="Marks obtained at last school" required>
                        {({ id, describedBy }) => <Input id={id} inputMode="decimal" placeholder="e.g. 438.5" aria-describedby={describedBy} {...detailsForm.register('last_school_marks')} />}
                      </FormField>
                      <FormField error={detailsForm.formState.errors.last_school_percentage?.message} label="Last-school percentage" required>
                        {({ id, describedBy }) => <Input id={id} inputMode="decimal" placeholder="e.g. 87.6" aria-describedby={describedBy} {...detailsForm.register('last_school_percentage')} />}
                      </FormField>
                    </div>

                    <div className="max-w-md">
                      <FormField error={detailsForm.formState.errors.last_school_id_or_roll_number?.message} label="Last-school student ID / roll number" required>
                        {({ id, describedBy }) => <Input id={id} placeholder="e.g. SCH-708-24" aria-describedby={describedBy} {...detailsForm.register('last_school_id_or_roll_number')} />}
                      </FormField>
                    </div>

                    <section className="space-y-4 border-t border-slate-100 pt-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="flex items-center gap-2 font-heading text-base font-bold text-slate-950 sm:text-lg">
                            <span aria-hidden="true">📎</span>
                            <span>Admission documents</span>
                          </h3>
                          <p className="mt-0.5 text-xs text-slate-500">
                            Upload the four required documents. Migration and character certificates are optional and may be provided later. Files can be PDF, JPG, JPEG, or PNG.
                          </p>
                        </div>
                        <span className={`rounded-full border px-3 py-1 text-xs font-bold ${
                          requiredDocumentsSelected === requiredAdmissionDocuments.length
                            ? 'border-emerald-300 bg-emerald-100 text-emerald-800'
                            : 'border-sky-200 bg-sky-50 text-sky-700'
                        }`}>
                          {requiredDocumentsSelected} / {requiredAdmissionDocuments.length} Required Uploaded
                        </span>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        {submissionDocumentTypes.map((type) => {
                          const required = requiredAdmissionDocuments.includes(type)
                          const file = documentFiles[type]
                          const inputId = `admission-document-${type}`
                          return (
                            <div
                              className={`rounded-2xl border p-4 transition-colors ${
                                file
                                  ? 'border-emerald-300 bg-emerald-50/60 shadow-sm'
                                  : 'border-slate-200/90 bg-slate-50/70 hover:bg-sky-50/40'
                              }`}
                              key={type}
                            >
                              <div className="mb-2.5 flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span className="flex size-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-base shadow-sm">
                                    {documentIcons[type]}
                                  </span>
                                  <div>
                                    <label className="block cursor-pointer text-xs font-bold text-slate-800" htmlFor={inputId}>
                                      {documentLabels[type]}{required ? <span className="ml-1 text-rose-600" aria-label="required">*</span> : null}
                                    </label>
                                    <span className={`text-[11px] ${required ? 'text-slate-400' : 'font-medium text-teal-700'}`}>
                                      {required ? 'Required' : 'Optional — you may provide this later.'}
                                    </span>
                                  </div>
                                </div>
                                {file ? (
                                  <button className="text-[11px] font-bold text-rose-600 hover:underline" onClick={() => clearDocumentFile(type)} type="button">
                                    Remove
                                  </button>
                                ) : null}
                              </div>
                              <div className="mt-2 flex min-w-0 items-center gap-2.5">
                                <label className="shrink-0 cursor-pointer rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-100" htmlFor={inputId}>
                                  Choose File
                                </label>
                                <span className={`truncate text-xs ${file ? 'font-bold text-emerald-800' : 'text-slate-500'}`}>
                                  {file ? `✓ ${file.name}` : 'No file chosen'}
                                </span>
                                <input
                                  accept=".pdf,.jpg,.jpeg,.png"
                                  className="sr-only"
                                  id={inputId}
                                  key={`${type}-${file?.name ?? 'empty'}`}
                                  onChange={(event) => handleDocumentSelection(type, event.currentTarget.files?.[0])}
                                  required={required}
                                  type="file"
                                />
                              </div>
                              {documentErrors[type] ? <p className="mt-1.5 text-[11px] font-semibold text-rose-600">{documentErrors[type]}</p> : null}
                            </div>
                          )
                        })}
                      </div>
                    </section>

                    {submissionError ? <ErrorState title="Admission submission failed" description={submissionError.message} /> : null}

                    <div className="flex flex-wrap items-center gap-3.5 border-t border-slate-100 pt-5">
                      <Button
                        className="admission-submit-button rounded-full px-7 py-3 text-xs font-bold sm:text-sm"
                        disabled={mutation.isPending || !selectedClass}
                        type="submit"
                      >
                        {mutation.isPending ? 'Submitting application and documents…' : 'Submit admission application'}
                        {!mutation.isPending ? <span aria-hidden="true">→</span> : null}
                      </Button>
                      <Link
                        className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-100 px-5 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-200 sm:text-sm"
                        state={{ inquiryCode: verifiedInquiry.credentials.inquiry_code }}
                        to="/application/status"
                      >
                        Change inquiry details
                      </Link>
                    </div>
                  </form>
                </>
              ) : null}
            </div>
          ) : null}

          {verifiedInquiry && !verifiedInquiry.status.admission && mutation.data ? (
            <div className="grid gap-3">
              <SuccessState
                title="Admission application submitted"
                description={`Your admission application is under review. The school administration will update you shortly. ${uploadedDocuments.filter((type) => requiredAdmissionDocuments.includes(type)).length} of ${requiredAdmissionDocuments.length} required documents uploaded.`}
              />
              <p className="text-sm text-slate-600">
                For more information, contact administration at{' '}
                <a className="font-semibold text-teal-800 underline" href="tel:+918967558216">+91 8967558216</a>
                {' '}or{' '}
                <a className="font-semibold text-teal-800 underline" href="mailto:rpsschoolroh@gmail.com">rpsschoolroh@gmail.com</a>.
              </p>
              {failedDocuments.length ? (
                <section className="grid gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4">
                  <div>
                    <h2 className="font-semibold">Some documents need another upload attempt</h2>
                    <p className="text-sm text-slate-700">Your application is saved. Select replacements for missing files and retry; you do not need to submit the application again.</p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {failedDocuments.map((type) => (
                      <FormField error={documentErrors[type]} key={type} label={documentLabels[type]} required>
                        {({ id }) => (
                          <input
                            accept=".pdf,.jpg,.jpeg,.png"
                            className="block w-full text-sm"
                            id={id}
                            onChange={(event) => handleDocumentSelection(type, event.currentTarget.files?.[0])}
                            type="file"
                          />
                        )}
                      </FormField>
                    ))}
                  </div>
                  <Button
                    className="w-fit rounded-full"
                    disabled={retryUploadMutation.isPending || failedDocuments.some((type) => !documentFiles[type])}
                    onClick={() => retryUploadMutation.mutate(failedDocuments)}
                    type="button"
                  >
                    {retryUploadMutation.isPending ? 'Retrying uploads…' : 'Retry failed document uploads'}
                  </Button>
                </section>
              ) : null}
              <Link
                className="w-fit text-sm font-medium text-teal-800 underline-offset-4 hover:underline"
                state={{ inquiryCode: verifiedInquiry.credentials.inquiry_code }}
                to="/application/status"
              >
                Check application status
              </Link>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <AdmissionWorkflowContact />

      <Dialog onOpenChange={setShowApplicationSuccess} open={showApplicationSuccess && Boolean(mutation.data)}>
        <DialogContent className="relative overflow-hidden rounded-3xl border border-emerald-100 bg-white p-6 text-center shadow-2xl sm:max-w-md sm:p-8">
          <div aria-hidden="true" className="admission-submit-confetti pointer-events-none absolute inset-0 overflow-hidden">
            {Array.from({ length: 28 }, (_, index) => (
              <span
                className="admission-submit-confetti-piece"
                key={index}
                style={{
                  animationDelay: `${(index % 7) * 0.12}s`,
                  backgroundColor: ['#fbbf24', '#38bdf8', '#34d399', '#fb7185', '#a78bfa'][index % 5],
                  left: `${(index * 37) % 100}%`,
                }}
              />
            ))}
          </div>
          <DialogHeader className="relative z-10">
            <div className="mx-auto mb-2 flex size-16 items-center justify-center rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-3xl text-white shadow-lg">
              🎉
            </div>
            <DialogTitle className="font-heading text-2xl font-bold text-slate-950">Application Submitted!</DialogTitle>
            <DialogDescription className="text-sm leading-relaxed text-slate-600">
              Your admission application and uploaded documents for{' '}
              <strong className="text-slate-950">{verifiedInquiry?.status.student_name ?? 'your student'}</strong> have been received for staff review.
            </DialogDescription>
          </DialogHeader>
          <div className="relative z-10 mt-2 rounded-2xl border border-dashed border-amber-300 bg-amber-50 p-3.5">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-amber-700">Application Reference ID</span>
            <span className="font-heading text-xl font-bold text-slate-950">{mutation.data?.admission.admission_code}</span>
          </div>
          <DialogFooter className="relative z-10 mt-2 flex-col gap-2 sm:flex-row">
            <Link
              className="flex-1 rounded-full bg-slate-950 px-4 py-2.5 text-center text-sm font-bold text-white transition hover:bg-sky-800"
              state={{ inquiryCode: verifiedInquiry?.credentials.inquiry_code }}
              to="/application/status"
            >
              View Inquiry Status
            </Link>
            <Button className="flex-1 rounded-full" onClick={() => setShowApplicationSuccess(false)} type="button" variant="outline">
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdmissionWorkflowSurface>
  )
}

export { PublicPortalLayout }
