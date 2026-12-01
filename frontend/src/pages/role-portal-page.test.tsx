import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RolePortalPage } from '@/pages/role-portal-page'
import { AuthContext, type AuthContextValue } from '@/features/auth/auth-context'
import { rolePortalApi } from '@/features/school/role-portal-api'
import { schoolApi } from '@/features/school/school-api'

const apiMocks = vi.hoisted(() => ({
  teachers: {
    meStudents: vi.fn(),
    meProfile: vi.fn(),
    updateMeProfile: vi.fn(),
  },
  academics: {
    examinations: vi.fn(),
    examinationRoster: vi.fn(),
    enterMarks: vi.fn(),
    results: vi.fn(),
  },
}))

const portalMocks = vi.hoisted(() => ({
  teachingAssignments: { list: vi.fn() },
  assignments: { list: vi.fn() },
  timetable: { list: vi.fn() },
  assessments: { list: vi.fn() },
  events: { list: vi.fn() },
}))

vi.mock('@/features/school/school-api', () => ({ schoolApi: apiMocks }))
vi.mock('@/features/school/role-portal-api', () => ({ rolePortalApi: portalMocks }))

const teacherContext: AuthContextValue = {
  user: {
    id: 21,
    first_name: 'Mina',
    last_name: 'Teacher',
    email: 'mina.teacher@example.test',
    phone: null,
    roles: ['TEACHER'],
    permissions: [
      'students.read_assigned',
      'teachers.read_own_profile',
      'assignments.read',
      'timetable.read',
      'assessments.read',
      'events.read',
      'academics.marks.manage',
      'academics.results.read',
    ],
    status: 'active',
  },
  isAuthenticated: true,
  isLoading: false,
  isLoggingIn: false,
  isLoggingOut: false,
  sessionExpired: false,
  login: vi.fn(),
  logout: vi.fn(),
}

function renderTeacherPortal() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <AuthContext.Provider value={teacherContext}>
          <RolePortalPage role="teacher" />
        </AuthContext.Provider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

afterEach(() => {
  vi.clearAllMocks()
})

describe('teacher examination workspace', () => {
  it('saves scores only for the selected examination roster components', async () => {
    const user = userEvent.setup()
    vi.mocked(schoolApi.teachers.meStudents).mockResolvedValue({
      items: [],
      pagination: {
        page: 1,
        limit: 100,
        total_records: 0,
        total_pages: 0,
      },
    })
    vi.mocked(schoolApi.teachers.meProfile).mockResolvedValue({
      id: 7,
      employee_no: 'RPS-TCH-00007',
      first_name: 'Mina',
      middle_name: null,
      last_name: 'Teacher',
      email: 'mina.teacher@example.test',
      phone: null,
      alternate_phone: null,
      date_of_birth: null,
      gender: null,
      designation: 'Science Teacher',
      department: null,
      qualification: null,
      experience_years: null,
      employment_type: null,
      permanent_address: null,
      current_address: null,
      city: null,
      state: null,
      postal_code: null,
      joining_date: '2024-04-01',
      status: 'active',
    })
    vi.mocked(rolePortalApi.teachingAssignments.list).mockResolvedValue([])
    vi.mocked(rolePortalApi.assignments.list).mockResolvedValue([])
    vi.mocked(rolePortalApi.timetable.list).mockResolvedValue([])
    vi.mocked(rolePortalApi.assessments.list).mockResolvedValue([])
    vi.mocked(rolePortalApi.events.list).mockResolvedValue([])
    vi.mocked(schoolApi.academics.examinations).mockResolvedValue([
      {
        id: 21,
        name: 'Term 1',
        class_id: 8,
        examination_type: 'term',
        start_date: '2026-11-02',
        end_date: '2026-11-13',
        status: 'scheduled',
        description: null,
        subjects: [],
      },
    ])
    vi.mocked(schoolApi.academics.examinationRoster).mockResolvedValue([
      {
        student_id: 51,
        student_code: 'RPS00051',
        student_name: 'Aarav Sharma',
        roll_number: 4,
        subjects: [
          {
            subject_id: 12,
            subject_name: 'Mathematics',
            components: [
              {
                id: 31,
                name: 'Written',
                max_marks: 100,
                passing_marks: 40,
                obtained_marks: null,
                status: null,
                remarks: null,
              },
            ],
          },
        ],
      },
    ])
    vi.mocked(schoolApi.academics.enterMarks).mockResolvedValue({
      examination_id: 21,
      saved_count: 1,
    })

    renderTeacherPortal()

    await user.selectOptions(
      await screen.findByRole('combobox', { name: 'Examination' }),
      '21',
    )
    expect(await screen.findByText('Aarav Sharma')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Mathematics Written score'), '85')
    await user.click(screen.getByRole('button', { name: 'Save marks' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Examination marks saved.')
    expect(schoolApi.academics.enterMarks).toHaveBeenCalledWith(21, [
      {
        student_id: 51,
        component_id: 31,
        status: 'PRESENT',
        obtained_marks: 85,
        remarks: null,
      },
    ])
    expect(screen.queryByRole('heading', { name: 'Create assessment' })).not.toBeInTheDocument()
  })
})
