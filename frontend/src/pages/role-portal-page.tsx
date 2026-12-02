import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  BookOpenCheck,
  CalendarDays,
  ClipboardList,
  FileCheck2,
  School,
  UserRound,
  Users,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { SchoolScene } from '@/components/illustrations/school-scene'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState, ErrorState, LoadingState, SuccessState } from '@/components/ui/async-state'
import { PageHeader } from '@/components/ui/page-header'
import { useAuth } from '@/features/auth/auth-context'
import {
  rolePortalApi,
  type EventCreate,
  type SchoolAssessment,
  type SchoolAssignment,
  type SchoolEvent,
  type TimetableEntry,
} from '@/features/school/role-portal-api'
import { schoolApi } from '@/features/school/school-api'
import type {
  AcademicMarkInput,
  Student,
} from '@/features/school/school-api'
import { toApiError } from '@/lib/api/api-error'

const queryKeys = {
  students: ['role-portal', 'students'],
  teachingAssignments: ['role-portal', 'teaching-assignments'],
  assignments: ['role-portal', 'assignments'],
  timetable: ['role-portal', 'timetable'],
  assessments: ['role-portal', 'assessments'],
  events: ['role-portal', 'events'],
  academicExaminations: ['role-portal', 'academic-examinations'],
}

const portalDataCardIcons: Record<string, LucideIcon> = {
  Assignments: ClipboardList,
  'Assessments and results': FileCheck2,
  Timetable: CalendarDays,
  'School events': CalendarDays,
}

function usePortalQueries(isTeacher: boolean) {
  const { user } = useAuth()
  const canRead = (permission: string) => user?.permissions?.includes(permission) ?? false
  const students = useQuery({
    queryKey: queryKeys.students,
    queryFn: () => isTeacher
      ? schoolApi.teachers.meStudents({ page: 1, limit: 100, sort_by: 'first_name', sort_order: 'asc' })
      : schoolApi.students.list(
          { page: 1, limit: 100, sort_by: 'first_name', sort_order: 'asc' },
          {},
        ),
    enabled: isTeacher ? canRead('students.read_assigned') : canRead('students.read'),
  })
  const profile = useQuery({
    queryKey: ['role-portal', 'teacher-profile'],
    queryFn: schoolApi.teachers.meProfile,
    enabled: isTeacher && canRead('teachers.read_own_profile'),
  })
  const teachingAssignments = useQuery({
    queryKey: queryKeys.teachingAssignments,
    queryFn: rolePortalApi.teachingAssignments.list,
    enabled: isTeacher,
  })
  const assignments = useQuery({
    queryKey: queryKeys.assignments,
    queryFn: rolePortalApi.assignments.list,
    enabled: canRead('assignments.read'),
  })
  const timetable = useQuery({
    queryKey: queryKeys.timetable,
    queryFn: rolePortalApi.timetable.list,
    enabled: canRead('timetable.read'),
  })
  const assessments = useQuery({
    queryKey: queryKeys.assessments,
    queryFn: rolePortalApi.assessments.list,
    enabled: canRead('assessments.read'),
  })
  const events = useQuery({
    queryKey: queryKeys.events,
    queryFn: rolePortalApi.events.list,
    enabled: canRead('events.read'),
  })
  const academicExaminations = useQuery({
    queryKey: queryKeys.academicExaminations,
    queryFn: () => schoolApi.academics.examinations(),
    enabled: isTeacher && canRead('academics.marks.manage'),
  })
  return {
    students,
    profile,
    teachingAssignments,
    assignments,
    timetable,
    assessments,
    events,
    academicExaminations,
  }
}

function formatDay(day: number) {
  return ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][day] ?? '—'
}

function StudentPortal({
  role,
  students,
  assignments,
  timetable,
  assessments,
  events,
}: {
  role: 'student' | 'parent'
  students: Student[]
  assignments: SchoolAssignment[]
  timetable: TimetableEntry[]
  assessments: SchoolAssessment[]
  events: SchoolEvent[]
}) {
  const [attachmentError, setAttachmentError] = useState('')
  return (
    <>
      <PageHeader
        title={role === 'parent' ? 'Parent portal' : 'Student portal'}
        description={
          role === 'parent'
            ? 'View the school information and learning updates for children linked to your account.'
            : 'View your school profile, assignments, timetable, assessments, and school events.'
        }
      />
      <div className="grid gap-5">
        <section className="animate-enter relative isolate min-h-44 overflow-hidden rounded-[1.75rem] bg-[linear-gradient(110deg,#153754_0%,#23666d_100%)] px-6 py-6 text-white shadow-xl shadow-slate-950/10 sm:px-8 sm:py-7">
          <div className="relative z-10 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-200">
              {role === 'parent' ? 'Family portal' : 'Student portal'}
            </p>
            <h2 className="mt-3 font-heading text-2xl font-semibold tracking-tight sm:text-3xl">
              {role === 'parent' ? 'Stay connected to their learning.' : 'Your school day, all in one place.'}
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-100">
              {role === 'parent'
                ? 'View linked student records, assignments, schedules, assessments, and published school events.'
                : 'Keep up with assignments, your timetable, assessments, and published school events.'}
            </p>
          </div>
          <SchoolScene className="school-scene-float pointer-events-none absolute -bottom-2 right-0 hidden w-[min(38%,20rem)] opacity-95 sm:block" />
        </section>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {role === 'parent' ? (
                <Users aria-hidden="true" className="size-4 text-teal-800" />
              ) : (
                <UserRound aria-hidden="true" className="size-4 text-teal-800" />
              )}
              {role === 'parent' ? 'Linked students' : 'My profile'}
            </CardTitle>
            <CardDescription>
              {role === 'parent'
                ? 'Student records are linked using the registered parent email and mobile number.'
                : 'Only student records matching your registered school email are shown.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {students.length ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {students.map((student) => (
                  <article className="rounded-xl border border-border bg-background p-4" key={student.id}>
                    <h2 className="font-semibold text-slate-950">
                      {student.first_name} {student.last_name}
                    </h2>
                    <dl className="mt-3 grid gap-2 text-sm text-slate-600">
                      <div className="flex justify-between gap-3">
                        <dt>Admission number</dt><dd>{student.admission_no || 'Not assigned'}</dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt>Current class ID</dt><dd>{student.current_class_id ?? 'Not assigned'}</dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt>Date of birth</dt><dd>{student.date_of_birth}</dd>
                      </div>
                      {student.email ? (
                        <div className="flex justify-between gap-3">
                          <dt>Email</dt><dd className="break-all text-right">{student.email}</dd>
                        </div>
                      ) : null}
                      {student.phone ? (
                        <div className="flex justify-between gap-3">
                          <dt>Mobile</dt><dd>{student.phone}</dd>
                        </div>
                      ) : null}
                      <div className="flex justify-between gap-3">
                        <dt>Status</dt><dd className="capitalize">{student.status}</dd>
                      </div>
                    </dl>
                  </article>
                ))}
              </div>
            ) : (
              <EmptyState
                title="No linked student profile"
                description="Ask the school office to confirm the student contact details and account link."
              />
            )}
          </CardContent>
        </Card>

        <div className="grid gap-5 xl:grid-cols-2">
          <DataCard title="Assignments" empty="No published assignments are available.">
            {assignments.map((assignment) => (
              <article className="border-b border-border py-3 last:border-0" key={assignment.id}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-medium text-slate-900">{assignment.title}</h3>
                  <span className="text-xs text-slate-500">Due {assignment.due_date}</span>
                </div>
                <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{assignment.details}</p>
                {assignment.attachments.map((file) => (
                  <button
                    className="mt-2 block text-left text-xs font-medium text-teal-800 underline hover:text-teal-950"
                    key={file.id}
                    onClick={() => {
                      void rolePortalApi.assignments.downloadAttachment(assignment.id, file.id).then((blob) => {
                        const url = URL.createObjectURL(blob)
                        const link = document.createElement('a')
                        link.href = url
                        link.download = file.file_name
                        link.click()
                        URL.revokeObjectURL(url)
                      }).catch((error: unknown) => setAttachmentError(toApiError(error).message))
                    }}
                    type="button"
                  >
                    Download {file.file_name}
                  </button>
                ))}
              </article>
            ))}
          </DataCard>
          <DataCard title="Assessments and results" empty="No published assessments are available.">
            {assessments.map((assessment) => (
              <article className="border-b border-border py-3 last:border-0" key={assessment.id}>
                <h3 className="font-medium text-slate-900">{assessment.name}</h3>
                <p className="mt-1 text-sm text-slate-600">
                  {assessment.assessment_type.replaceAll('_', ' ')} · {assessment.assessment_date} · Max {assessment.max_score}
                </p>
                {assessment.results.map((result) => (
                  <p className="mt-1 text-sm font-medium text-teal-900" key={result.id}>
                    {result.result_status === 'absent' ? 'Absent' : `Score: ${result.score}`}
                    {result.remarks ? ` · ${result.remarks}` : ''}
                  </p>
                ))}
              </article>
            ))}
          </DataCard>
          <DataCard title="Timetable" empty="No timetable periods are available.">
            {timetable.map((entry) => (
              <div className="flex flex-wrap justify-between gap-2 border-b border-border py-3 text-sm last:border-0" key={entry.id}>
                <span className="font-medium text-slate-900">{formatDay(entry.day_of_week)}</span>
                <span className="text-slate-600">{entry.start_time.slice(0, 5)}–{entry.end_time.slice(0, 5)}</span>
                <span className="text-slate-600">Class {entry.class_id} · Subject {entry.subject_id}</span>
              </div>
            ))}
          </DataCard>
          <DataCard title="School events" empty="No school events are available.">
            {events.map((event) => (
              <article className="border-b border-border py-3 last:border-0" key={event.id}>
                <h3 className="font-medium text-slate-900">{event.title}</h3>
                <p className="mt-1 text-sm text-slate-600">{new Date(event.starts_at).toLocaleString()}</p>
                <p className="mt-1 text-sm text-slate-600">{event.description}</p>
              </article>
            ))}
          </DataCard>
        </div>
        {attachmentError ? (
          <ErrorState title="Attachment download failed" description={attachmentError} />
        ) : null}
      </div>
    </>
  )
}

function DataCard({
  title,
  empty,
  children,
}: {
  title: string
  empty: string
  children: ReactNode
}) {
  const isEmpty = Array.isArray(children) ? children.length === 0 : !children
  const Icon = portalDataCardIcons[title] ?? School
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon aria-hidden="true" className="size-4 text-teal-800" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isEmpty ? (
          <p className="text-sm text-slate-500">{empty}</p>
        ) : children}
      </CardContent>
    </Card>
  )
}

export function RolePortalPage({ role }: { role: 'student' | 'parent' | 'teacher' }) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const isTeacher = role === 'teacher'
  const data = usePortalQueries(isTeacher)
  const [statusMessage, setStatusMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [academicExamId, setAcademicExamId] = useState('')

  const invalidate = async (...keys: (readonly string[])[]) => {
    await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })))
  }

  async function runOperation(
    action: () => Promise<unknown>,
    message: string,
    keys: (readonly string[])[],
    form?: HTMLFormElement,
  ) {
    setSaving(true)
    setErrorMessage('')
    setStatusMessage('')
    try {
      await action()
      await invalidate(...keys)
      setStatusMessage(message)
      form?.reset()
    } catch (error) {
      setErrorMessage(toApiError(error).message)
    } finally {
      setSaving(false)
    }
  }

  function submit(
    event: FormEvent<HTMLFormElement>,
    action: (form: FormData) => Promise<unknown>,
    message: string,
    keys: (readonly string[])[],
  ) {
    event.preventDefault()
    const form = event.currentTarget
    return runOperation(() => action(new FormData(form)), message, keys, form)
  }

  const assignments = data.assignments.data ?? []
  const timetable = data.timetable.data ?? []
  const assessments = data.assessments.data ?? []
  const events = data.events.data ?? []
  const students = data.students.data?.items ?? []
  const academicExaminations = data.academicExaminations.data ?? []
  const selectedAcademicExam = academicExaminations.find(
    (examination) => examination.id === Number(academicExamId),
  )
  const academicRoster = useQuery({
    queryKey: ['role-portal', 'academic-roster', academicExamId],
    queryFn: () => schoolApi.academics.examinationRoster(Number(academicExamId)),
    enabled: isTeacher && selectedAcademicExam?.status === 'scheduled',
  })
  const canReadAcademicResults = user?.permissions?.includes('academics.results.read') ?? false
  const academicResults = useQuery({
    queryKey: ['role-portal', 'academic-results', academicExamId],
    queryFn: () => schoolApi.academics.results(Number(academicExamId)),
    enabled: isTeacher
      && canReadAcademicResults
      && (selectedAcademicExam?.status === 'published' || selectedAcademicExam?.status === 'locked'),
  })
  const teacherProfile = data.profile.data
  const teachingAssignments = data.teachingAssignments.data ?? []
  const currentRoles = user?.roles ?? []
  const loadErrors = [
    data.students.error,
    data.profile.error,
    data.teachingAssignments.error,
    data.assignments.error,
    data.timetable.error,
    data.assessments.error,
    data.events.error,
    data.academicExaminations.error,
  ].filter(Boolean)

  if (
    data.students.isPending
    || data.assignments.isPending
    || data.timetable.isPending
    || data.assessments.isPending
    || data.events.isPending
    || data.academicExaminations.isLoading
    || (isTeacher && (data.profile.isPending || data.teachingAssignments.isPending))
  ) {
    return <LoadingState label="Loading your school portal" />
  }
  if (loadErrors.length) {
    return (
      <ErrorState
        description={toApiError(loadErrors[0]).message}
        onRetry={() => void Promise.all([
          data.students.refetch(),
          data.profile.refetch(),
          data.teachingAssignments.refetch(),
          data.assignments.refetch(),
          data.timetable.refetch(),
          data.assessments.refetch(),
          data.events.refetch(),
          data.academicExaminations.refetch(),
        ])}
        title="Portal data could not be loaded"
      />
    )
  }

  if (!isTeacher) {
    return (
      <StudentPortal
        assignments={assignments}
        assessments={assessments}
        events={events.filter((event) => event.status === 'published')}
        role={role}
        students={students}
        timetable={timetable}
      />
    )
  }

  const isAdmin = currentRoles.includes('ADMIN') || currentRoles.includes('SUPER_ADMIN')
  const activeClasses = [...new Map(teachingAssignments.map((item) => [
    item.class_id,
    { id: item.class_id, academic_year: item.academic_year },
  ])).values()]
  const mappedOptions = teachingAssignments.map((item) => ({
    value: `${item.class_id}:${item.subject_id}`,
    label: `${item.class_name}${item.section ? ` · ${item.section}` : ''} · ${item.academic_year} · ${item.subject_name}`,
  }))

  function saveExaminationMarks(event: FormEvent<HTMLFormElement>, studentId: number) {
    event.preventDefault()
    if (!selectedAcademicExam) return

    setErrorMessage('')
    setStatusMessage('')
    const formData = new FormData(event.currentTarget)
    const marks: AcademicMarkInput[] = []
    for (const subject of academicRoster.data?.find((student) => student.student_id === studentId)?.subjects ?? []) {
      for (const component of subject.components) {
        const status = String(formData.get(`status:${component.id}`)) as AcademicMarkInput['status']
        const scoreValue = String(formData.get(`score:${component.id}`) ?? '')
        const remarks = String(formData.get(`remarks:${component.id}`) ?? '').trim()
        if (status === 'PRESENT' && !scoreValue.trim()) {
          setErrorMessage(`Enter a score for ${subject.subject_name} · ${component.name}, or mark the student absent.`)
          return
        }
        const score = status === 'PRESENT' ? Number(scoreValue) : null
        if (score !== null && (!Number.isFinite(score) || score < 0 || score > component.max_marks)) {
          setErrorMessage(`${subject.subject_name} · ${component.name} must be between 0 and ${component.max_marks}.`)
          return
        }
        marks.push({
          student_id: studentId,
          component_id: component.id,
          status,
          obtained_marks: score,
          remarks: remarks || null,
        })
      }
    }

    void runOperation(
      () => schoolApi.academics.enterMarks(selectedAcademicExam.id, marks),
      'Examination marks saved.',
      [['role-portal', 'academic-roster', academicExamId]],
      event.currentTarget,
    )
  }

  return (
    <>
      <PageHeader
        title="Teacher workspace"
        description="View your assigned sections and students, manage academic work, and send school events for administrator review."
      />
      {statusMessage ? <div className="mb-5"><SuccessState title="Saved" description={statusMessage} /></div> : null}
      {errorMessage ? <div className="mb-5"><ErrorState description={errorMessage} title="Could not save changes" /></div> : null}
      <div className="mb-5 flex flex-wrap gap-2">
        <Link className="rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium text-teal-900 hover:bg-teal-50" to="/inquiries">Review inquiries</Link>
        <Link className="rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium text-teal-900 hover:bg-teal-50" to="/admissions">Review admissions</Link>
        <a className="rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium text-teal-900 hover:bg-teal-50" href="#assigned-students">My students</a>
        <Link className="rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium text-teal-900 hover:bg-teal-50" to="/events">School events</Link>
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BookOpenCheck aria-hidden="true" className="size-4 text-teal-800" />
              My teaching assignments
            </CardTitle>
            <CardDescription>School administrators manage these class, section, year, and subject assignments.</CardDescription>
          </CardHeader>
          <CardContent>
            {teachingAssignments.map((item) => (
              <div className="border-b border-border py-3 last:border-0" key={`${item.class_id}:${item.subject_id}`}>
                <p className="font-medium">{item.class_name}{item.section ? ` · Section ${item.section}` : ''}</p>
                <p className="text-sm text-muted-foreground">{item.academic_year} · {item.subject_name}</p>
              </div>
            ))}
            {!teachingAssignments.length ? (
              <EmptyState title="No teaching assignments" description="Ask the school administrator to assign your classes and subjects." />
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserRound aria-hidden="true" className="size-4 text-teal-800" />
              My profile
            </CardTitle>
            <CardDescription>
              {teacherProfile?.employee_no} · {teacherProfile?.designation || 'Teacher'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => void submit(
              event,
              (form) => schoolApi.teachers.updateMeProfile({
                email: String(form.get('email')),
                phone: String(form.get('phone') || '') || null,
                alternate_phone: String(form.get('alternate_phone') || '') || null,
                current_address: String(form.get('current_address') || '') || null,
                permanent_address: String(form.get('permanent_address') || '') || null,
                city: String(form.get('city') || '') || null,
                state: String(form.get('state') || '') || null,
                postal_code: String(form.get('postal_code') || '') || null,
              }),
              'Your profile was updated.',
              [['role-portal', 'teacher-profile']],
            )}>
              <label className="grid gap-1 text-sm font-medium" htmlFor="teacher-profile-email">Work email</label>
              <input className="min-h-10 rounded-lg border border-input px-3 text-sm" defaultValue={teacherProfile?.email ?? ''} id="teacher-profile-email" name="email" required type="email" />
              <label className="grid gap-1 text-sm font-medium" htmlFor="teacher-profile-phone">Phone</label>
              <input className="min-h-10 rounded-lg border border-input px-3 text-sm" defaultValue={teacherProfile?.phone ?? ''} id="teacher-profile-phone" name="phone" type="tel" />
              <label className="grid gap-1 text-sm font-medium" htmlFor="teacher-profile-alt-phone">Alternate phone</label>
              <input className="min-h-10 rounded-lg border border-input px-3 text-sm" defaultValue={teacherProfile?.alternate_phone ?? ''} id="teacher-profile-alt-phone" name="alternate_phone" type="tel" />
              <label className="grid gap-1 text-sm font-medium sm:col-span-2" htmlFor="teacher-profile-current-address">Current address</label>
              <textarea className="min-h-16 rounded-lg border border-input px-3 py-2 text-sm sm:col-span-2" defaultValue={teacherProfile?.current_address ?? ''} id="teacher-profile-current-address" name="current_address" />
              <label className="grid gap-1 text-sm font-medium sm:col-span-2" htmlFor="teacher-profile-permanent-address">Permanent address</label>
              <textarea className="min-h-16 rounded-lg border border-input px-3 py-2 text-sm sm:col-span-2" defaultValue={teacherProfile?.permanent_address ?? ''} id="teacher-profile-permanent-address" name="permanent_address" />
              <label className="grid gap-1 text-sm font-medium" htmlFor="teacher-profile-city">City</label>
              <input className="min-h-10 rounded-lg border border-input px-3 text-sm" defaultValue={teacherProfile?.city ?? ''} id="teacher-profile-city" name="city" />
              <label className="grid gap-1 text-sm font-medium" htmlFor="teacher-profile-state">State</label>
              <input className="min-h-10 rounded-lg border border-input px-3 text-sm" defaultValue={teacherProfile?.state ?? ''} id="teacher-profile-state" name="state" />
              <label className="grid gap-1 text-sm font-medium" htmlFor="teacher-profile-postal-code">Postal code</label>
              <input className="min-h-10 rounded-lg border border-input px-3 text-sm" defaultValue={teacherProfile?.postal_code ?? ''} id="teacher-profile-postal-code" name="postal_code" />
              <button className="min-h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50 sm:col-span-2" disabled={saving} type="submit">Save profile</button>
            </form>
          </CardContent>
        </Card>

        <Card id="assigned-students">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users aria-hidden="true" className="size-4 text-teal-800" />
              My assigned students
            </CardTitle>
            <CardDescription>
              Only students in sections assigned to you are shown ({students.length} loaded).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {students.map((student) => (
              <article className="border-b border-border py-3 last:border-0" key={student.id}>
                <p className="font-medium">{student.first_name} {student.last_name}</p>
                <p className="text-sm text-muted-foreground">
                  {student.student_code} · Class record {student.current_class_id ?? 'not assigned'}
                </p>
                {student.email || student.phone ? (
                  <p className="mt-1 text-sm text-slate-600">
                    {[student.email, student.phone].filter(Boolean).join(' · ')}
                  </p>
                ) : null}
              </article>
            ))}
            {!students.length ? (
              <EmptyState title="No assigned students" description="No active students are enrolled in your assigned sections." />
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ClipboardList aria-hidden="true" className="size-4 text-teal-800" />
              Create assignment
            </CardTitle>
            <CardDescription>Assignments start as drafts and are hidden from students until published.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="grid gap-3" onSubmit={(event) => void submit(
              event,
              async (form) => {
                const [selectedClassId, selectedSubjectId] = String(form.get('teaching_assignment')).split(':').map(Number)
                const assignment = await rolePortalApi.assignments.create({
                  title: String(form.get('title')),
                  details: String(form.get('details')),
                  class_id: selectedClassId,
                  subject_id: selectedSubjectId,
                  due_date: String(form.get('due_date')),
                })
                const file = form.get('attachment')
                if (file instanceof File && file.size > 0) {
                  try {
                    await rolePortalApi.assignments.uploadAttachment(assignment.id, file)
                  } catch (error) {
                    throw new Error(
                      `Assignment saved as a draft, but the attachment failed to upload: ${toApiError(error).message}`,
                      { cause: error },
                    )
                  }
                }
              },
              'Assignment saved as a draft.',
              [queryKeys.assignments],
            )}>
              <label className="grid gap-1 text-sm font-medium" htmlFor="assignment-title">Title</label>
              <input className="min-h-10 rounded-lg border border-input px-3 text-sm" id="assignment-title" maxLength={200} name="title" required />
              <label className="grid gap-1 text-sm font-medium" htmlFor="assignment-details">Instructions</label>
              <textarea className="min-h-24 rounded-lg border border-input px-3 py-2 text-sm" id="assignment-details" maxLength={10000} name="details" required />
              <label className="grid gap-1 text-sm font-medium" htmlFor="assignment-mapping">Class and subject</label>
              <select className="min-h-10 rounded-lg border border-input px-3 text-sm" id="assignment-mapping" name="teaching_assignment" required>
                <option value="">Select mapped class and subject</option>
                {mappedOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
              <label className="grid gap-1 text-sm font-medium" htmlFor="assignment-due-date">Due date</label>
              <input className="min-h-10 rounded-lg border border-input px-3 text-sm" id="assignment-due-date" name="due_date" type="date" required />
              <label className="grid gap-1 text-sm font-medium" htmlFor="assignment-attachment">Optional attachment (PDF, JPG, JPEG, PNG; configured size limit)</label>
              <input accept=".pdf,.jpg,.jpeg,.png" className="min-h-10 rounded-lg border border-input px-3 py-2 text-sm" id="assignment-attachment" name="attachment" type="file" />
              <button className="min-h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50" disabled={saving} type="submit">Save draft</button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ClipboardList aria-hidden="true" className="size-4 text-teal-800" />
              Assignments
            </CardTitle>
            <CardDescription>Publish a draft when it is ready for students.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {assignments.length ? assignments.map((assignment) => (
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-3" key={assignment.id}>
                <div><p className="font-medium">{assignment.title}</p><p className="text-sm text-muted-foreground">{assignment.status} · due {assignment.due_date}</p></div>
                {assignment.status === 'draft' ? <button className="rounded-lg border border-teal-200 px-3 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-50" disabled={saving} onClick={() => void runOperation(() => rolePortalApi.assignments.publish(assignment.id), 'Assignment published.', [queryKeys.assignments])} type="button">Publish</button> : null}
              </div>
            )) : <p className="text-sm text-muted-foreground">No assignments have been created.</p>}
          </CardContent>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileCheck2 aria-hidden="true" className="size-4 text-teal-800" />
              Examination marks
            </CardTitle>
            <CardDescription>
              Select an examination created by the school. You can enter marks only for your assigned subjects; administrators publish final results.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {data.academicExaminations.isError ? (
              <ErrorState description={toApiError(data.academicExaminations.error).message} onRetry={() => void data.academicExaminations.refetch()} />
            ) : null}
            <label className="grid max-w-xl gap-1 text-sm font-medium" htmlFor="academic-exam-select">
              Examination
              <select
                className="min-h-10 rounded-lg border border-input px-3 text-sm"
                id="academic-exam-select"
                onChange={(event) => setAcademicExamId(event.target.value)}
                value={academicExamId}
              >
                <option value="">Select an examination</option>
                {academicExaminations.map((examination) => (
                  <option key={examination.id} value={examination.id}>
                    {examination.name} · {examination.start_date} · {examination.status}
                  </option>
                ))}
              </select>
            </label>
            {!academicExaminations.length ? (
              <EmptyState
                title="No examinations available"
                description="The school must schedule an examination for one of your assigned classes before marks can be entered."
              />
            ) : null}
            {selectedAcademicExam?.status === 'scheduled' ? (
              academicRoster.isPending ? <LoadingState label="Loading examination roster" /> : null
            ) : null}
            {academicRoster.error ? (
              <ErrorState description={toApiError(academicRoster.error).message} onRetry={() => void academicRoster.refetch()} />
            ) : null}
            {selectedAcademicExam?.status === 'scheduled' && academicRoster.data?.length === 0 ? (
              <EmptyState title="No eligible students" description="There are no active students in this examination class assigned to your subjects." />
            ) : null}
            {selectedAcademicExam?.status === 'scheduled' ? (
              <div className="space-y-4">
                {academicRoster.data?.map((student) => (
                  <article className="rounded-xl border border-border p-4" key={student.student_id}>
                    <h3 className="font-semibold">{student.student_name}</h3>
                    <p className="text-sm text-muted-foreground">
                      {student.student_code}{student.roll_number ? ` · Roll ${student.roll_number}` : ''}
                    </p>
                    <form className="mt-4 grid gap-4" onSubmit={(event) => saveExaminationMarks(event, student.student_id)}>
                      {student.subjects.map((subject) => (
                        <fieldset className="grid gap-3 rounded-lg bg-slate-50 p-3" key={subject.subject_id}>
                          <legend className="px-1 text-sm font-semibold">{subject.subject_name}</legend>
                          {subject.components.map((component) => (
                            <div className="grid gap-2 sm:grid-cols-4" key={component.id}>
                              <label className="text-sm sm:col-span-1" htmlFor={`mark-status-${student.student_id}-${component.id}`}>
                                {component.name} · max {component.max_marks}
                              </label>
                              <select
                                className="min-h-10 rounded-lg border border-input px-3 text-sm"
                                defaultValue={component.status === 'ABSENT' || component.status === 'EXEMPTED' ? component.status : 'PRESENT'}
                                id={`mark-status-${student.student_id}-${component.id}`}
                                name={`status:${component.id}`}
                              >
                                <option value="PRESENT">Present</option>
                                <option value="ABSENT">Absent</option>
                                <option value="EXEMPTED">Exempted</option>
                              </select>
                              <input
                                aria-label={`${subject.subject_name} ${component.name} score`}
                                className="min-h-10 rounded-lg border border-input px-3 text-sm"
                                defaultValue={component.obtained_marks ?? ''}
                                max={component.max_marks}
                                min="0"
                                name={`score:${component.id}`}
                                placeholder="Score"
                                step="0.01"
                                type="number"
                              />
                              <input
                                aria-label={`${subject.subject_name} ${component.name} remarks`}
                                className="min-h-10 rounded-lg border border-input px-3 text-sm"
                                defaultValue={component.remarks ?? ''}
                                maxLength={500}
                                name={`remarks:${component.id}`}
                                placeholder="Optional remarks"
                              />
                            </div>
                          ))}
                        </fieldset>
                      ))}
                      {student.subjects.length ? (
                        <button className="min-h-10 justify-self-start rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50" disabled={saving} type="submit">
                          Save marks
                        </button>
                      ) : <p className="text-sm text-muted-foreground">No subjects are assigned to you for this student.</p>}
                    </form>
                  </article>
                ))}
              </div>
            ) : null}
            {(selectedAcademicExam?.status === 'published' || selectedAcademicExam?.status === 'locked') && canReadAcademicResults ? (
              <section className="space-y-3">
                <h3 className="font-semibold">Published results for your subjects</h3>
                {academicResults.isPending ? <LoadingState label="Loading published results" /> : null}
                {academicResults.error ? (
                  <ErrorState description={toApiError(academicResults.error).message} onRetry={() => void academicResults.refetch()} />
                ) : null}
                {academicResults.data?.length ? academicResults.data.map((result) => {
                  const resultStudent = students.find((student) => student.id === result.student_id)
                  const studentName = resultStudent
                    ? `${resultStudent.first_name} ${resultStudent.last_name}`
                    : `Student ${result.student_id}`
                  return (
                    <article className="rounded-lg border border-border p-3" key={result.student_id}>
                      <p className="font-medium">
                        {studentName} · {result.percentage}% · Grade {result.grade} · {result.status}
                      </p>
                      <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                        {result.subjects.map((subject) => (
                          <li key={subject.subject_id}>
                            {subject.subject_name}: {subject.obtained_marks}/{subject.max_marks} · {subject.grade} · {subject.status}
                          </li>
                        ))}
                      </ul>
                    </article>
                  )
                }) : null}
              </section>
            ) : null}
            {selectedAcademicExam && selectedAcademicExam.status !== 'scheduled' && selectedAcademicExam.status !== 'published' && selectedAcademicExam.status !== 'locked' ? (
              <p className="text-sm text-muted-foreground">This examination is not scheduled yet. Marks entry will be available after the administrator schedules it.</p>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarDays aria-hidden="true" className="size-4 text-teal-800" />
              Create timetable period
            </CardTitle>
            <CardDescription>Periods that overlap for a class or teacher are rejected by the API.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => void submit(
              event,
              (form) => {
                const [selectedClassId, selectedSubjectId] = String(form.get('teaching_assignment')).split(':').map(Number)
                return rolePortalApi.timetable.create({
                  class_id: selectedClassId,
                  subject_id: selectedSubjectId,
                  day_of_week: Number(form.get('day_of_week')),
                  start_time: String(form.get('start_time')),
                  end_time: String(form.get('end_time')),
                  room: String(form.get('room') || ''),
                  academic_year: String(form.get('academic_year')),
                })
              },
              'Timetable period saved.',
              [queryKeys.timetable],
            )}>
              <label className="grid gap-1 text-sm font-medium" htmlFor="timetable-mapping">Class and subject</label>
              <select className="min-h-10 rounded-lg border border-input px-3 text-sm" id="timetable-mapping" name="teaching_assignment" required>
                <option value="">Select mapped class and subject</option>
                {mappedOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
              <label className="grid gap-1 text-sm font-medium" htmlFor="timetable-day">Weekday</label>
              <select className="min-h-10 rounded-lg border border-input px-3 text-sm" id="timetable-day" name="day_of_week">{['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((day, index) => <option key={day} value={index}>{day}</option>)}</select>
              <label className="grid gap-1 text-sm font-medium" htmlFor="timetable-start">Start time</label>
              <input className="min-h-10 rounded-lg border border-input px-3 text-sm" id="timetable-start" name="start_time" type="time" required />
              <label className="grid gap-1 text-sm font-medium" htmlFor="timetable-end">End time</label>
              <input className="min-h-10 rounded-lg border border-input px-3 text-sm" id="timetable-end" name="end_time" type="time" required />
              <label className="grid gap-1 text-sm font-medium" htmlFor="timetable-room">Room (optional)</label>
              <input className="min-h-10 rounded-lg border border-input px-3 text-sm" id="timetable-room" maxLength={100} name="room" />
              <label className="grid gap-1 text-sm font-medium" htmlFor="timetable-year">Academic year</label>
              <select className="min-h-10 rounded-lg border border-input px-3 text-sm" defaultValue={activeClasses[0]?.academic_year ?? ''} id="timetable-year" name="academic_year" required>
                <option value="">Select an academic year</option>
                {[...new Set(activeClasses.map((schoolClass) => schoolClass.academic_year))]
                  .sort((left, right) => right.localeCompare(left))
                  .map((year) => <option key={year} value={year}>{year}</option>)}
              </select>
              <button className="min-h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50 sm:col-span-2" disabled={saving} type="submit">Save timetable period</button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarDays aria-hidden="true" className="size-4 text-teal-800" />
              Timetable
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {timetable.map((entry) => <p className="border-b border-border py-2 text-sm" key={entry.id}>{formatDay(entry.day_of_week)} · {entry.start_time.slice(0, 5)}–{entry.end_time.slice(0, 5)} · class {entry.class_id} · subject {entry.subject_id}</p>)}
            {!timetable.length ? <p className="text-sm text-muted-foreground">No timetable periods have been set.</p> : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarDays aria-hidden="true" className="size-4 text-teal-800" />
              Propose a school event
            </CardTitle>
            <CardDescription>Teacher events remain unpublished until an administrator reviews them.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="grid gap-3" onSubmit={(event) => void submit(
              event,
              (form) => rolePortalApi.events.create({
                title: String(form.get('title')),
                description: String(form.get('description')),
                starts_at: new Date(String(form.get('starts_at'))).toISOString(),
                ends_at: new Date(String(form.get('ends_at'))).toISOString(),
                venue: String(form.get('venue') || ''),
                audience: String(form.get('audience')) as EventCreate['audience'],
              }),
              'Event proposal submitted for administrator review.',
              [queryKeys.events],
            )}>
              <label className="grid gap-1 text-sm font-medium" htmlFor="event-title">Title</label>
              <input className="min-h-10 rounded-lg border border-input px-3 text-sm" id="event-title" maxLength={200} name="title" required />
              <label className="grid gap-1 text-sm font-medium" htmlFor="event-description">Description</label>
              <textarea className="min-h-20 rounded-lg border border-input px-3 py-2 text-sm" id="event-description" maxLength={10000} name="description" required />
              <label className="grid gap-1 text-sm font-medium" htmlFor="event-start">Start date and time (your device’s local time)</label>
              <input className="min-h-10 rounded-lg border border-input px-3 text-sm" id="event-start" name="starts_at" type="datetime-local" required />
              <label className="grid gap-1 text-sm font-medium" htmlFor="event-end">End date and time (your device’s local time)</label>
              <input className="min-h-10 rounded-lg border border-input px-3 text-sm" id="event-end" name="ends_at" type="datetime-local" required />
              <label className="grid gap-1 text-sm font-medium" htmlFor="event-venue">Venue (optional)</label>
              <input className="min-h-10 rounded-lg border border-input px-3 text-sm" id="event-venue" maxLength={200} name="venue" />
              <label className="grid gap-1 text-sm font-medium" htmlFor="event-audience">Audience</label>
              <select className="min-h-10 rounded-lg border border-input px-3 text-sm" id="event-audience" name="audience"><option value="all">Students and parents</option><option value="students">Students</option><option value="parents">Parents</option><option value="public">Public</option></select>
              <button className="min-h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50" disabled={saving} type="submit">Submit event for review</button>
            </form>
          </CardContent>
        </Card>
      </div>
      <p className="sr-only" aria-live="polite">{statusMessage || errorMessage}</p>
      {isAdmin ? <p className="mt-5 text-xs text-muted-foreground">This account has Administration permissions in addition to the Teacher role.</p> : null}
    </>
  )
}

export function SchoolEventsPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const events = useQuery({ queryKey: queryKeys.events, queryFn: rolePortalApi.events.list })
  const [busyEventId, setBusyEventId] = useState<number | null>(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [notice, setNotice] = useState('')
  const canReview = user?.permissions?.includes('events.review') ?? false

  async function review(eventId: number, decision: 'published' | 'rejected') {
    setBusyEventId(eventId)
    setErrorMessage('')
    setNotice('')
    try {
      await rolePortalApi.events.review(eventId, decision, decision === 'rejected' ? 'Not approved by Administration.' : undefined)
      await queryClient.invalidateQueries({ queryKey: queryKeys.events })
      setNotice(`Event ${decision}.`)
    } catch (error) {
      setErrorMessage(toApiError(error).message)
    } finally {
      setBusyEventId(null)
    }
  }

  return (
    <>
      <PageHeader title="School events" description="Published events are visible to their selected audience. Teacher proposals require administrator review." />
      {notice ? <div className="mb-4"><SuccessState title="Updated" description={notice} /></div> : null}
      {errorMessage ? <div className="mb-4"><ErrorState title="Event update failed" description={errorMessage} /></div> : null}
      {events.isPending ? <LoadingState label="Loading school events" /> : null}
      {events.error ? <ErrorState description={toApiError(events.error).message} onRetry={() => void events.refetch()} /> : null}
      {events.data?.length === 0 ? <EmptyState title="No school events" description="No published or pending events are available." /> : null}
      <div className="grid gap-4">
        {events.data?.map((event) => (
          <Card key={event.id}>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><CardTitle>{event.title}</CardTitle><CardDescription>{new Date(event.starts_at).toLocaleString()} · {event.venue || 'Venue to be announced'}</CardDescription></div>
                <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold capitalize text-teal-900">{event.status.replaceAll('_', ' ')}</span>
              </div>
            </CardHeader>
            <CardContent>
              <p className="whitespace-pre-wrap text-sm text-slate-700">{event.description}</p>
              {event.rejection_reason ? <p className="mt-2 text-sm text-destructive">Reason: {event.rejection_reason}</p> : null}
              {canReview && event.status === 'pending_review' ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  <button className="min-h-9 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground disabled:opacity-50" disabled={busyEventId === event.id} onClick={() => void review(event.id, 'published')} type="button">Approve and publish</button>
                  <button className="min-h-9 rounded-lg border border-destructive/30 px-3 text-sm font-semibold text-destructive disabled:opacity-50" disabled={busyEventId === event.id} onClick={() => void review(event.id, 'rejected')} type="button">Reject</button>
                </div>
              ) : null}
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  )
}
