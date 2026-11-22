import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { PermissionGate } from '@/components/auth/permission-gate'
import { ClassRecordSelector } from '@/components/school/class-record-selector'
import { RecordList } from '@/components/school/record-list'
import { FormDialog } from '@/components/school/form-dialog'
import { StatusBadge } from '@/components/school/status-badge'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { PageHeader } from '@/components/ui/page-header'
import { SearchField } from '@/components/ui/search-field'
import { SearchableSelect } from '@/components/ui/searchable-select'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { EmptyState, ErrorState, LoadingState, SuccessState } from '@/components/ui/async-state'
import { toApiError } from '@/lib/api/api-error'
import {
  personNamePattern,
  personNameValidationMessage,
  tenDigitPhonePattern,
  tenDigitPhoneValidationMessage,
} from '@/lib/validation'
import type { ApiPagination } from '@/lib/api/types'
import { useAuth } from '@/features/auth/auth-context'
import { schoolApi, type Teacher, type TeacherCreate } from '@/features/school/school-api'

const pageSize = 10
const teacherSchema = z.object({
  first_name: z.string().trim().min(1).max(100).regex(personNamePattern, personNameValidationMessage),
  middle_name: z.string().trim().max(100).refine((value) => !value || personNamePattern.test(value), personNameValidationMessage),
  last_name: z.string().trim().min(1).max(100).regex(personNamePattern, personNameValidationMessage),
  email: z.string().email(),
  phone: z.string().trim().regex(tenDigitPhonePattern, tenDigitPhoneValidationMessage),
  joining_date: z.string().min(1),
  date_of_birth: z.string(),
  gender: z.string(),
  alternate_phone: z.string().trim().refine((value) => !value || tenDigitPhonePattern.test(value), tenDigitPhoneValidationMessage),
  designation: z.string(),
  department: z.string(),
  qualification: z.string(),
  experience_years: z.string().refine(
    (value) => value === '' || (Number(value) >= 0 && Number(value) <= 999.9),
    'Enter a valid number of years.',
  ),
  employment_type: z.string(),
  permanent_address: z.string(),
  current_address: z.string(),
  city: z.string(),
  state: z.string(),
  postal_code: z.string(),
  initial_password: z.string(),
  status: z.enum(['active', 'inactive', 'resigned']),
})

type TeacherFormValues = z.infer<typeof teacherSchema>
const defaultValues: TeacherFormValues = {
  first_name: '',
  middle_name: '',
  last_name: '',
  email: '',
  phone: '',
  joining_date: '',
  date_of_birth: '',
  gender: '',
  alternate_phone: '',
  designation: '',
  department: '',
  qualification: '',
  experience_years: '',
  employment_type: '',
  permanent_address: '',
  current_address: '',
  city: '',
  state: '',
  postal_code: '',
  initial_password: '',
  status: 'active',
}

function useTeacherList(search: string, status: string, page: number) {
  return useQuery({
    queryKey: ['teachers', { search, status, page, limit: pageSize }],
    queryFn: () =>
      schoolApi.teachers.list(
        { page, limit: pageSize, sort_by: 'first_name', sort_order: 'asc' },
        { search: search || undefined, status: status || undefined },
      ),
  })
}

function TeacherFormDialog({
  teacher,
  open,
  onOpenChange,
}: {
  teacher: Teacher | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [formError, setFormError] = useState<string | null>(null)
  const isEditing = teacher !== null
  const form = useForm<TeacherFormValues>({
    resolver: zodResolver(teacherSchema),
    defaultValues: teacher
      ? {
          first_name: teacher.first_name,
          middle_name: teacher.middle_name ?? '',
          last_name: teacher.last_name,
          email: teacher.email,
          phone: teacher.phone ?? '',
          joining_date: teacher.joining_date ?? '',
          date_of_birth: teacher.date_of_birth ?? '',
          gender: teacher.gender ?? '',
          alternate_phone: teacher.alternate_phone ?? '',
          designation: teacher.designation ?? '',
          department: teacher.department ?? '',
          qualification: teacher.qualification ?? '',
          experience_years: teacher.experience_years === null
            ? ''
            : String(teacher.experience_years),
          employment_type: teacher.employment_type ?? '',
          permanent_address: teacher.permanent_address ?? '',
          current_address: teacher.current_address ?? '',
          city: teacher.city ?? '',
          state: teacher.state ?? '',
          postal_code: teacher.postal_code ?? '',
          initial_password: '',
          status: teacher.status,
        }
      : defaultValues,
  })

  const mutation = useMutation({
    mutationFn: (values: TeacherFormValues) => {
      if (teacher) {
        return schoolApi.teachers.update(teacher.id, {
          first_name: values.first_name,
          middle_name: values.middle_name || null,
          last_name: values.last_name,
          email: values.email,
          phone: values.phone,
          joining_date: values.joining_date,
          status: values.status,
          date_of_birth: values.date_of_birth || null,
          gender: values.gender || null,
          alternate_phone: values.alternate_phone || null,
          designation: values.designation || null,
          department: values.department || null,
          qualification: values.qualification || null,
          experience_years: values.experience_years === ''
            ? null
            : Number(values.experience_years),
          employment_type: values.employment_type || null,
          permanent_address: values.permanent_address || null,
          current_address: values.current_address || null,
          city: values.city || null,
          state: values.state || null,
          postal_code: values.postal_code || null,
        })
      }

      const payload: TeacherCreate = {
        first_name: values.first_name,
        middle_name: values.middle_name || undefined,
        last_name: values.last_name,
        email: values.email,
        phone: values.phone,
        joining_date: values.joining_date,
        initial_password: values.initial_password || undefined,
        date_of_birth: values.date_of_birth || undefined,
        gender: values.gender || undefined,
        alternate_phone: values.alternate_phone || undefined,
        designation: values.designation || undefined,
        department: values.department || undefined,
        qualification: values.qualification || undefined,
        experience_years: values.experience_years === ''
          ? undefined
          : Number(values.experience_years),
        employment_type: values.employment_type || undefined,
        permanent_address: values.permanent_address || undefined,
        current_address: values.current_address || undefined,
        city: values.city || undefined,
        state: values.state || undefined,
        postal_code: values.postal_code || undefined,
      }
      return schoolApi.teachers.create(payload)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['teachers'] })
      onOpenChange(false)
    },
    onError: (error) => setFormError(toApiError(error).message),
  })

  return (
    <FormDialog
      description={isEditing
        ? 'Update the teacher profile and employment status.'
        : 'Employee ID is generated automatically. Add an initial password to create a linked teacher login account.'}
      onOpenChange={onOpenChange}
      open={open}
      title={isEditing ? 'Edit teacher' : 'Add teacher'}
    >
      {formError ? (
        <Alert className="mb-4" variant="destructive">
          <AlertTitle>Teacher could not be saved</AlertTitle>
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      ) : null}
      <form className="grid gap-4 sm:grid-cols-2" noValidate onSubmit={form.handleSubmit((values) => {
        setFormError(null)
        mutation.mutate(values)
      })}>
        {!isEditing ? (
          <p className="text-sm text-muted-foreground sm:col-span-2">
            Employee ID will be assigned after the teacher record is saved.
          </p>
        ) : null}
        <FormField error={form.formState.errors.first_name?.message} label="First name" required>
          {({ id, describedBy }) => (
            <Input id={id} aria-describedby={describedBy} {...form.register('first_name')} />
          )}
        </FormField>
        <FormField error={form.formState.errors.middle_name?.message} label="Middle name">
          {({ id, describedBy }) => (
            <Input id={id} aria-describedby={describedBy} {...form.register('middle_name')} />
          )}
        </FormField>
        <FormField error={form.formState.errors.last_name?.message} label="Last name" required>
          {({ id, describedBy }) => (
            <Input id={id} aria-describedby={describedBy} {...form.register('last_name')} />
          )}
        </FormField>
        <FormField error={form.formState.errors.email?.message} label="Work email" required>
          {({ id, describedBy }) => (
            <Input id={id} type="email" aria-describedby={describedBy} {...form.register('email')} />
          )}
        </FormField>
        <FormField error={form.formState.errors.phone?.message} label="Phone" required>
          {({ id, describedBy }) => (
            <Input id={id} type="tel" aria-describedby={describedBy} {...form.register('phone')} />
          )}
        </FormField>
        <FormField error={form.formState.errors.joining_date?.message} label="Joining date" required>
          {({ id, describedBy }) => (
            <Input id={id} type="date" aria-describedby={describedBy} {...form.register('joining_date')} />
          )}
        </FormField>
        {isEditing ? (
          <FormField error={form.formState.errors.status?.message} label="Employment status" required>
            {({ id, describedBy }) => (
              <select
                id={id}
                aria-describedby={describedBy}
                className="h-10 rounded-lg border border-input bg-white px-3 text-sm"
                {...form.register('status')}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="resigned">Resigned</option>
              </select>
            )}
          </FormField>
        ) : null}
        <FormField error={form.formState.errors.date_of_birth?.message} label="Date of birth">
          {({ id, describedBy }) => (
            <Input id={id} type="date" aria-describedby={describedBy} {...form.register('date_of_birth')} />
          )}
        </FormField>
        <FormField error={form.formState.errors.gender?.message} label="Gender">
          {({ id, describedBy }) => (
            <Input id={id} aria-describedby={describedBy} {...form.register('gender')} />
          )}
        </FormField>
        <FormField error={form.formState.errors.alternate_phone?.message} label="Alternate phone">
          {({ id, describedBy }) => (
            <Input id={id} type="tel" aria-describedby={describedBy} {...form.register('alternate_phone')} />
          )}
        </FormField>
        <FormField error={form.formState.errors.designation?.message} label="Designation">
          {({ id, describedBy }) => (
            <Input id={id} aria-describedby={describedBy} {...form.register('designation')} />
          )}
        </FormField>
        <FormField error={form.formState.errors.department?.message} label="Department">
          {({ id, describedBy }) => (
            <Input id={id} aria-describedby={describedBy} {...form.register('department')} />
          )}
        </FormField>
        <FormField error={form.formState.errors.qualification?.message} label="Qualification">
          {({ id, describedBy }) => (
            <Input id={id} aria-describedby={describedBy} {...form.register('qualification')} />
          )}
        </FormField>
        <FormField error={form.formState.errors.experience_years?.message} label="Experience (years)">
          {({ id, describedBy }) => (
            <Input id={id} min="0" step="0.1" type="number" aria-describedby={describedBy} {...form.register('experience_years')} />
          )}
        </FormField>
        <FormField error={form.formState.errors.employment_type?.message} label="Employment type">
          {({ id, describedBy }) => (
            <Input id={id} aria-describedby={describedBy} {...form.register('employment_type')} />
          )}
        </FormField>
        <FormField error={form.formState.errors.current_address?.message} label="Current address">
          {({ id, describedBy }) => (
            <textarea className="min-h-16 rounded-lg border border-input px-3 py-2 text-sm" id={id} aria-describedby={describedBy} {...form.register('current_address')} />
          )}
        </FormField>
        <FormField error={form.formState.errors.permanent_address?.message} label="Permanent address">
          {({ id, describedBy }) => (
            <textarea className="min-h-16 rounded-lg border border-input px-3 py-2 text-sm" id={id} aria-describedby={describedBy} {...form.register('permanent_address')} />
          )}
        </FormField>
        <FormField error={form.formState.errors.city?.message} label="City">
          {({ id, describedBy }) => (
            <Input id={id} aria-describedby={describedBy} {...form.register('city')} />
          )}
        </FormField>
        <FormField error={form.formState.errors.state?.message} label="State">
          {({ id, describedBy }) => (
            <Input id={id} aria-describedby={describedBy} {...form.register('state')} />
          )}
        </FormField>
        <FormField error={form.formState.errors.postal_code?.message} label="Postal code">
          {({ id, describedBy }) => (
            <Input id={id} aria-describedby={describedBy} {...form.register('postal_code')} />
          )}
        </FormField>
        {!isEditing ? (
          <FormField
            error={form.formState.errors.initial_password?.message}
            label="Initial login password"
            description="Optional. Leave blank if you will link an existing TEACHER account later."
          >
            {({ id, describedBy }) => (
              <Input
                autoComplete="new-password"
                id={id}
                aria-describedby={describedBy}
                {...form.register('initial_password')}
                type="password"
              />
            )}
          </FormField>
        ) : null}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button onClick={() => onOpenChange(false)} type="button" variant="outline">Cancel</Button>
          <Button disabled={mutation.isPending} type="submit">
            {mutation.isPending ? 'Saving…' : isEditing ? 'Save changes' : 'Create teacher'}
          </Button>
        </div>
      </form>
    </FormDialog>
  )
}

function TeacherAssignmentsDialog({
  teacher,
  open,
  onOpenChange,
}: {
  teacher: Teacher | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [classId, setClassId] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const canEdit = user?.permissions?.includes('teachers.update') ?? false
  const canAssign = canEdit
    && (user?.permissions?.includes('classes.read') ?? false)
    && (user?.permissions?.includes('subjects.read') ?? false)
  const enabled = open && teacher !== null
  const assignmentsQuery = useQuery({
    queryKey: ['teachers', teacher?.id, 'class-subjects'],
    queryFn: () => schoolApi.teachers.classSubjects(teacher!.id),
    enabled,
  })
  const historyQuery = useQuery({
    queryKey: ['teachers', teacher?.id, 'assignment-history'],
    queryFn: () => schoolApi.teachers.assignmentHistory(teacher!.id),
    enabled,
  })
  const classesQuery = useQuery({
    queryKey: ['classes', 'active-options'],
    queryFn: () => schoolApi.classes.list(
      { page: 1, limit: 100, sort_by: 'name', sort_order: 'asc' },
      { status: 'active' },
    ),
    enabled: enabled && canAssign,
  })
  const offeringsQuery = useQuery({
    queryKey: ['classes', classId, 'subjects'],
    queryFn: () => schoolApi.classes.subjects(Number(classId)),
    enabled: enabled && canAssign && Boolean(classId),
  })
  const assignmentMutation = useMutation({
    mutationFn: () => schoolApi.teachers.assignClassSubject(
      teacher!.id,
      Number(classId),
      Number(subjectId),
    ),
    onSuccess: async () => {
      setMessage('Teacher assignment saved.')
      setErrorMessage(null)
      setSubjectId('')
      await queryClient.invalidateQueries({ queryKey: ['teachers', teacher?.id, 'class-subjects'] })
      await queryClient.invalidateQueries({ queryKey: ['teachers', teacher?.id, 'assignment-history'] })
    },
    onError: (error) => setErrorMessage(toApiError(error).message),
  })
  const removalMutation = useMutation({
    mutationFn: (assignment: { class_id: number; subject_id: number }) =>
      schoolApi.teachers.removeClassSubject(teacher!.id, assignment.class_id, assignment.subject_id),
    onSuccess: async () => {
      setMessage('Teacher assignment removed.')
      await queryClient.invalidateQueries({ queryKey: ['teachers', teacher?.id, 'class-subjects'] })
      await queryClient.invalidateQueries({ queryKey: ['teachers', teacher?.id, 'assignment-history'] })
    },
    onError: (error) => setErrorMessage(toApiError(error).message),
  })

  return (
    <FormDialog
      description="These are class-specific subject teaching allocations. They are separate from the single designated class teacher."
      onOpenChange={onOpenChange}
      open={open}
      title={teacher ? `Teaching assignments — ${teacher.first_name} ${teacher.last_name}` : 'Teaching assignments'}
    >
      {message ? <SuccessState title="Assignment updated" description={message} /> : null}
      {errorMessage ? (
        <Alert className="mt-3" variant="destructive">
          <AlertTitle>Assignment failed</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}
      {assignmentsQuery.isLoading ? <LoadingState label="Loading teaching assignments" /> : null}
      {assignmentsQuery.error ? (
        <ErrorState description={toApiError(assignmentsQuery.error).message} onRetry={() => void assignmentsQuery.refetch()} />
      ) : null}
      {assignmentsQuery.data ? (
        assignmentsQuery.data.length ? (
          <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200">
            {assignmentsQuery.data.map((assignment) => (
              <li className="flex items-center justify-between gap-3 p-3" key={`${assignment.class_id}-${assignment.subject_id}`}>
                <span className="text-sm">
                  <strong>{assignment.subject_name}</strong>
                  <span className="block text-xs text-slate-500">{assignment.class_name}</span>
                </span>
                {canEdit ? <ConfirmDialog
                  confirmLabel="Remove assignment"
                  description="Remove this teacher’s class-specific subject allocation?"
                  onConfirm={async () => removalMutation.mutateAsync(assignment)}
                  title="Remove teaching assignment"
                  destructive
                  trigger={<Button size="sm" variant="outline">Remove</Button>}
                /> : null}
              </li>
            ))}
          </ul>
        ) : <EmptyState title="No teaching assignments" description="No class-specific subject allocations are assigned to this teacher." />
      ) : null}
      {historyQuery.error ? (
        <ErrorState description={toApiError(historyQuery.error).message} onRetry={() => void historyQuery.refetch()} />
      ) : null}
      {historyQuery.data ? (
        <details className="mt-4 rounded-lg border border-slate-200 p-3">
          <summary className="cursor-pointer text-sm font-medium">Assignment history</summary>
          {historyQuery.data.length ? (
            <ul className="mt-3 space-y-2 text-sm">
              {historyQuery.data.map((event, index) => (
                <li key={`${event.changed_at}-${event.assignment_type}-${index}`}>
                  <span className="capitalize">{event.action}</span>
                  {' · '}
                  {event.assignment_type === 'class_teacher' ? 'Class teacher' : event.subject_name}
                  {' · '}
                  {event.class_name}{event.section ? ` · Section ${event.section}` : ''}
                  {' · '}{event.academic_year}
                  {' · '}{new Date(event.changed_at).toLocaleString()}
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-sm text-slate-500">No assignment changes have been recorded.</p>}
        </details>
      ) : null}
      {canAssign ? <form className="grid gap-3 rounded-lg border border-slate-200 p-4" onSubmit={(event) => {
        event.preventDefault()
        setMessage(null)
        setErrorMessage(null)
        assignmentMutation.mutate()
      }}>
        <p className="text-sm font-medium">Assign a subject in a class</p>
        {classesQuery.error ? (
          <ErrorState description={toApiError(classesQuery.error).message} onRetry={() => void classesQuery.refetch()} />
        ) : (
          <ClassRecordSelector
            classes={classesQuery.data?.items ?? []}
            labelPrefix="Active class"
            onChange={(_, schoolClass) => {
              setClassId(schoolClass ? String(schoolClass.id) : '')
              setSubjectId('')
            }}
          />
        )}
        {offeringsQuery.error ? (
          <ErrorState description={toApiError(offeringsQuery.error).message} onRetry={() => void offeringsQuery.refetch()} />
        ) : (
          <SearchableSelect
            label="Subject offered in selected class"
            onChange={setSubjectId}
            options={(offeringsQuery.data ?? []).filter((item) => item.is_active).map((item) => ({
              value: String(item.id),
              label: `${item.code} · ${item.name}`,
            }))}
            value={subjectId}
            disabled={!classId || offeringsQuery.isLoading}
          />
        )}
        <Button
          disabled={!classId || !subjectId || assignmentMutation.isPending || !offeringsQuery.data?.length}
          type="submit"
        >
          {assignmentMutation.isPending ? 'Assigning…' : 'Assign subject'}
        </Button>
        {offeringsQuery.data?.length === 0 ? (
          <p className="text-xs text-amber-700">This class has no active subject offerings. Add an offering from Class Management first.</p>
        ) : null}
      </form> : null}
    </FormDialog>
  )
}

export function TeachersPage() {
  const { user } = useAuth()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [editingTeacher, setEditingTeacher] = useState<Teacher | null>(null)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [assigningTeacher, setAssigningTeacher] = useState<Teacher | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const query = useTeacherList(search, status, page)
  const canEdit = user?.permissions?.includes('teachers.update') ?? false
  const pagination: ApiPagination | undefined = query.data?.pagination
  const columns = [
    { id: 'employee_no', header: 'Employee no.', cell: (teacher: Teacher) => teacher.employee_no },
    { id: 'name', header: 'Teacher', cell: (teacher: Teacher) => (
      <span className="font-medium">{teacher.first_name} {teacher.last_name}</span>
    ) },
    { id: 'email', header: 'Work email', cell: (teacher: Teacher) => teacher.email },
    { id: 'status', header: 'Status', cell: (teacher: Teacher) => <StatusBadge status={teacher.status} /> },
    { id: 'actions', header: 'Actions', cell: (teacher: Teacher) => (
      <div className="flex flex-wrap gap-2">
        <Button
          onClick={() => {
            setSuccessMessage(null)
            setAssigningTeacher(teacher)
          }}
          size="sm"
          variant="outline"
        >
          Teaching assignments
        </Button>
        {canEdit ? (
          <Button
            onClick={() => {
              setSuccessMessage(null)
              setEditingTeacher(teacher)
            }}
            size="sm"
            variant="ghost"
          >
            Edit
          </Button>
        ) : null}
      </div>
    ) },
  ]

  return (
    <>
      <PageHeader
        actions={
          <PermissionGate anyOf={['teachers.create']}>
            <Button onClick={() => {
              setSuccessMessage(null)
              setEditingTeacher(null)
              setIsCreateOpen(true)
            }}>Add teacher</Button>
          </PermissionGate>
        }
        description="Manage teacher profiles, employment status, and class-specific subject teaching allocations."
        title="Teachers"
      />
      {successMessage ? <SuccessState title="Teacher updated" description={successMessage} /> : null}
      <div className="mt-5">
        <RecordList
          columns={columns}
          emptyMessage="No teachers match these filters."
          error={query.error ? toApiError(query.error).message : undefined}
          getRowId={(teacher) => teacher.id}
          isLoading={query.isLoading}
          onPageChange={setPage}
          onRetry={() => void query.refetch()}
          pagination={pagination}
          rows={query.data?.items ?? []}
          toolbar={
            <div className="flex flex-col gap-3 sm:flex-row">
              <SearchField
                label="Search teachers by name or employee number"
                onChange={(value) => {
                  setSearch(value)
                  setPage(1)
                }}
                placeholder="Search name or employee no."
                value={search}
              />
              <label className="sr-only" htmlFor="teacher-status">Filter by status</label>
              <select
                className="h-10 rounded-lg border border-input bg-white px-3 text-sm"
                id="teacher-status"
                onChange={(event) => {
                  setStatus(event.target.value)
                  setPage(1)
                }}
                value={status}
              >
                <option value="">All statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="resigned">Resigned</option>
              </select>
            </div>
          }
        />
      </div>
      <TeacherFormDialog
        key={`${editingTeacher?.id ?? 'new'}-${isCreateOpen || editingTeacher !== null}`}
        onOpenChange={(open) => {
          setIsCreateOpen(open)
          if (!open) setEditingTeacher(null)
        }}
        open={isCreateOpen || editingTeacher !== null}
        teacher={editingTeacher}
      />
      <TeacherAssignmentsDialog
        key={`${assigningTeacher?.id ?? 'no-teacher'}-${assigningTeacher !== null}`}
        onOpenChange={(open) => {
          if (!open) setAssigningTeacher(null)
        }}
        open={assigningTeacher !== null}
        teacher={assigningTeacher}
      />
    </>
  )
}
