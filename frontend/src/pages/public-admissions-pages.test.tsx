import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '@/App'
import { AuthContext, type AuthContextValue } from '@/features/auth/auth-context'
import { admissionsApi, type PublicInquiryStatus } from '@/features/admissions/admissions-api'
import { rolePortalApi, type SchoolEvent } from '@/features/school/role-portal-api'
import { ApiError } from '@/lib/api/api-error'

const publicStatus: PublicInquiryStatus = {
  inquiry_code: 'INQ202600010',
  student_name: 'Taylor Example',
  status: 'INTERVIEW_PASS',
  rejection_reason: null,
  admission_for_class: 'Grade 5',
  created_at: '2026-11-06T09:00:00Z',
  updated_at: null,
  status_timeline: [],
  latest_interview: null,
  admission: null,
}

const unauthenticatedContext: AuthContextValue = {
  user: null,
  isAuthenticated: false,
  isLoading: false,
  isLoggingIn: false,
  isLoggingOut: false,
  sessionExpired: false,
  login: vi.fn(),
  logout: vi.fn(),
}

function renderPortal(path: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <AuthContext.Provider value={unauthenticatedContext}>
          <App />
        </AuthContext.Provider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('public parent admission portal', () => {
  it('updates inquiry-form progress as required fields are completed', async () => {
    const user = userEvent.setup()
    renderPortal('/apply')

    await screen.findByRole('heading', { name: 'Start an admission inquiry' })
    expect(screen.getByText('Academic Session 2026–2027 Open')).toBeInTheDocument()
    expect(screen.getByText('Complete this form to send an admission inquiry. Once submitted, keep the inquiry ID to check its status or update your details.')).toBeInTheDocument()
    expect(screen.getByText('Fields marked * are required. Please provide accurate information so the school can review your inquiry.')).toBeInTheDocument()
    const progress = screen.getByRole('progressbar', { name: 'Required fields completed' })
    expect(progress).toHaveAttribute('aria-valuenow', '9')

    await user.type(screen.getByLabelText(/Student first name/), 'Taylor')
    expect(progress).toHaveAttribute('aria-valuenow', '18')
  })

  it('shows submitted details and school contacts for duplicate inquiries, then allows edits and resubmission', async () => {
    const user = userEvent.setup()
    const createInquiry = vi.spyOn(admissionsApi.public, 'createInquiry').mockRejectedValue(
      new ApiError('Student inquiry already exists. Please contact school administration.', { status: 409 }),
    )
    renderPortal('/apply')

    await screen.findByRole('heading', { name: 'Start an admission inquiry' })
    await user.type(screen.getByLabelText(/Student first name/), 'Taylor')
    await user.type(screen.getByLabelText(/Student last name/), 'Example')
    await user.type(screen.getByLabelText(/Parent or guardian name/), 'Morgan Example')
    fireEvent.change(screen.getByLabelText(/Date of birth/), { target: { value: '2016-03-12' } })
    await user.type(screen.getByLabelText(/Parent mobile/), '9876543210')
    await user.type(screen.getByLabelText(/Parent email/), 'parent@example.com')
    await user.type(screen.getByLabelText(/Residential address/), '12 North School Road')
    await user.type(screen.getByLabelText(/Last school attended/), 'Example Primary')
    await user.type(screen.getByLabelText(/Current class or grade/), 'Grade 4')
    await user.type(screen.getByLabelText(/Requested class or grade/), 'Grade 5')
    await user.click(screen.getByRole('button', { name: 'Submit inquiry' }))

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Student inquiry already exists. Please contact school administration.')
    expect(dialog).toHaveTextContent('Taylor Example')
    expect(dialog).toHaveTextContent('Morgan Example')
    expect(dialog).toHaveTextContent('parent@example.com')
    expect(dialog).toHaveTextContent('9876543210')
    expect(within(dialog).getByRole('link', { name: '+91 8967558216' })).toHaveAttribute(
      'href',
      'tel:+918967558216',
    )
    expect(within(dialog).getByRole('link', { name: 'rpsschoolroh@gmail.com' })).toHaveAttribute(
      'href',
      'mailto:rpsschoolroh@gmail.com',
    )

    await user.click(within(dialog).getByRole('button', { name: 'Review and resubmit' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('alert')).toHaveTextContent('Possible duplicate inquiry')
    const firstName = screen.getByLabelText(/Student first name/)
    expect(firstName).toHaveValue('Taylor')
    await user.clear(firstName)
    await user.type(firstName, 'Jordan')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Submit inquiry' }))

    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(createInquiry).toHaveBeenCalledTimes(2)
    expect(createInquiry).toHaveBeenLastCalledWith(expect.objectContaining({ first_name: 'Jordan' }))
  })

  it('uses the shared inquiry menu and homepage-style admission and sign-in actions', async () => {
    renderPortal('/apply')

    expect(await screen.findByRole('heading', { name: 'Start an admission inquiry' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Start an admission inquiry' })).toBeInTheDocument()
    expect(screen.getByRole('complementary')).toHaveTextContent('A bright start begins here')
    expect(screen.queryByRole('navigation', { name: 'Admission services' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Admissions 2026–27, submit admission application' }))
      .toHaveAttribute('href', '/application/submit')
    const schoolNavigation = screen.getByRole('navigation', { name: 'School website' })
    expect(within(schoolNavigation).getAllByRole('button', { name: 'Inquiry' })).toHaveLength(1)

    await userEvent.setup().click(within(schoolNavigation).getByRole('button', { name: 'Inquiry' }))
    expect(within(schoolNavigation).getByRole('link', { name: 'New inquiry' })).toHaveAttribute('href', '/apply')
    expect(within(schoolNavigation).getByRole('link', { name: 'Check inquiry status' })).toHaveAttribute(
      'href',
      '/application/status',
    )
    expect(within(schoolNavigation).getByRole('link', { name: 'Update inquiry details' })).toHaveAttribute(
      'href',
      '/application/update',
    )
    expect(within(schoolNavigation).getByRole('link', { name: 'Student Admission' })).toHaveAttribute(
      'href',
      '/application/submit',
    )
    await userEvent.setup().click(screen.getByRole('button', { name: 'Sign in' }))
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login')
    expect(screen.getByRole('link', { name: 'Sign up as a New Student' })).toHaveAttribute(
      'href',
      '/student/register',
    )
    expect(screen.queryByRole('link', { name: 'Student Login' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Parent Login' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Teacher Login' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Administration Login' })).not.toBeInTheDocument()
  })

  it('shows school location, academic stages, alumni availability, and the requested FAQs on the home page', async () => {
    const user = userEvent.setup()
    vi.spyOn(rolePortalApi, 'publicEvents').mockResolvedValue([])
    renderPortal('/school/home')

    expect(await screen.findByRole('heading', { name: 'A pathway for every stage' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Admissions 2026–27, submit admission application' }))
      .toHaveAttribute('href', '/application/submit')
    expect(screen.getByRole('heading', { name: 'Primary' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Senior Secondary' })).toBeInTheDocument()
    expect(screen.getByText('Holistic Learning')).toBeInTheDocument()
    expect(screen.getByText('Vibrant Campus Life')).toBeInTheDocument()
    expect(screen.getByText('✦ Joyful Classrooms')).toBeInTheDocument()
    expect(screen.getByText('✦ Dedicated Mentors')).toBeInTheDocument()
    expect(screen.getByText('✦ Cultural & Sports Spirit')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Frequently Asked Questions' })).toBeInTheDocument()
    expect(screen.getByText('If you have questions beyond these quick answers, please reach out directly. We are happy to share current admissions and campus details.')).toBeInTheDocument()
    const faqAnswers = [
      [
        'When was the school established?',
        'RPS School Roh was established with a dedicated vision to bring modern, value-driven, and student-centered education to families in Roh and the surrounding Nawada region.',
      ],
      [
        'What is the age criteria for admission to Nursery?',
        'Children seeking admission to Nursery should typically be 3+ years of age as of March 31 of the academic session year, in alignment with NEP foundational stage guidelines.',
      ],
      [
        'What is the student-teacher ratio and the maximum number of students in a class?',
        'We maintain a supportive student-teacher ratio of approximately 25:1 with capped classroom sizes so every learner receives individualized mentorship, feedback, and encouragement.',
      ],
      [
        'What is the method of teaching in the preschool?',
        'Our preschool follows an experiential, play-way, and Montessori-inspired methodology blending storytelling, music, tactile learning kits, art, and outdoor sensory play.',
      ],
      [
        'What sporting activities does the school offer?',
        'Students enjoy structured physical education including athletics, cricket, football, badminton, kho-kho, kabaddi, yoga, and indoor chess & carrom tournaments.',
      ],
    ]
    for (const [question, answer] of faqAnswers) {
      await user.click(screen.getByText(question))
      expect(screen.getByText(answer)).toBeInTheDocument()
    }
    expect(screen.getByText('What sporting activities does the school offer?')).toBeInTheDocument()
    expect(screen.getByText('Stories from our alumni community will be shared here as it is published within the portal.')).toBeInTheDocument()
    expect(screen.getByText('Verified alumni stories will appear here as they are made available.')).toBeInTheDocument()
    expect(screen.queryByText('Sample profile')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Preview Alumni Spotlight' }))
    expect(screen.getByRole('heading', { name: 'Alumni spotlight' })).toBeInTheDocument()
    expect(screen.getByText('Verified alumni stories and achievements will appear here after the school publishes them.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '← Back to community notice' }))
    expect(screen.getByText('Verified alumni stories will appear here as they are made available.')).toBeInTheDocument()

    expect(screen.getByText('VISIT US')).toBeInTheDocument()
    expect(screen.getByText('View the school location and get directions before you visit RPS School, Roh.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Explore Primary (Class I–V) stage' }))
    const stageDialog = screen.getByRole('dialog')
    expect(within(stageDialog).getByRole('heading', { name: 'Primary' })).toBeInTheDocument()
    expect(within(stageDialog).getByRole('heading', { name: 'CBSE-aligned subject examples' })).toBeInTheDocument()
    expect(within(stageDialog).getByText('Environmental Studies (EVS)')).toBeInTheDocument()
    expect(within(stageDialog).getByText(/not a confirmed RPS subject list/)).toBeInTheDocument()
    expect(within(stageDialog).getByRole('link', { name: 'View full stage details' })).toHaveAttribute(
      'href',
      '/school/academics/primary',
    )
    await user.click(within(stageDialog).getByRole('button', { name: 'Close' }))

    await user.click(screen.getByRole('button', { name: 'Preview sample school notices' }))
    expect(screen.getByText('Academic Session 2026–27 Inquiry Desk Open')).toBeInTheDocument()
    expect(screen.getByText(/not confirmed or published by the school/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '← Back to portal status' }))

    expect(await screen.findByText('No public events published yet.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Preview upcoming academic milestones' }))
    expect(screen.getByText('Republic Day Parade & Flag Hoisting')).toBeInTheDocument()
    expect(screen.getByText(/these example activities and dates are not confirmed/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '← Back to calendar status' }))

    const schoolNavigation = screen.getByRole('navigation', { name: 'School website' })
    await user.click(within(schoolNavigation).getByRole('button', { name: 'Inquiry' }))
    expect(within(schoolNavigation).getByRole('link', { name: 'New inquiry' })).toHaveAttribute('href', '/apply')
    expect(within(schoolNavigation).getByRole('link', { name: 'Check inquiry status' })).toHaveAttribute(
      'href',
      '/application/status',
    )
    expect(within(schoolNavigation).getByRole('link', { name: 'Update inquiry details' })).toHaveAttribute(
      'href',
      '/application/update',
    )

    const directions = screen.getByRole('link', { name: 'Open directions' })
    expect(directions).toHaveAttribute('href', 'https://maps.app.goo.gl/TwzsvhhR1TEu3HBN6')
    expect(directions).toHaveAttribute('target', '_blank')
  })

  it('provides school navigation and stage-specific academic information', async () => {
    const user = userEvent.setup()
    renderPortal('/school/about/about-rps')

    expect(await screen.findByRole('heading', { name: 'About RPS' })).toBeInTheDocument()
    expect(screen.getByText('Sample website content — please have the school review and approve this information before publication.')).toBeInTheDocument()
    const schoolNavigation = screen.getByRole('navigation', { name: 'School website' })
    const academics = within(schoolNavigation).getByRole('button', { name: 'Academics' })
    await user.click(academics)
    expect(academics).toHaveAttribute('aria-expanded', 'true')
    await user.click(screen.getByRole('heading', { name: 'About RPS' }))
    expect(academics).toHaveAttribute('aria-expanded', 'false')
    await user.click(academics)
    await user.keyboard('{Escape}')
    expect(academics).toHaveAttribute('aria-expanded', 'false')
    await user.click(academics)

    await user.click(screen.getByRole('link', { name: 'Primary (Class I–V)' }))

    expect(await screen.findByRole('heading', { name: 'Primary (Class I–V)' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Primary (Class I–V)' })).toHaveAttribute('aria-current', 'page')
    expect(within(screen.getByRole('navigation', { name: 'School website' })).getByRole('button', { name: 'Academics' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    expect(screen.getByRole('heading', { name: 'Learning goals for this stage' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Strong foundations' })).toBeInTheDocument()
    expect(screen.getByText(/Illustrative programme overview/)).toBeInTheDocument()
    expect(schoolNavigation).toBeInTheDocument()
  })

  it('renders professional sample content for all six About pages', async () => {
    const aboutSamples = [
      ['/school/about/about-rps', 'About RPS', 'A place to learn and grow'],
      ['/school/about/chairmans-message', "Chairman's Message", 'A message from our leadership'],
      ['/school/about/principals-message', "Principal's Message", 'A message from our Principal'],
      ['/school/about/vision-mission', 'Vision & Mission', 'What guides us'],
      ['/school/about/infrastructure', 'Infrastructure', 'Spaces that support learning'],
      ['/school/about/teachers', 'Teachers', 'The people who support learning'],
    ] as const

    for (const [path, title, eyebrow] of aboutSamples) {
      const { unmount } = renderPortal(path)
      expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
      expect(screen.getByText(eyebrow)).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Our approach' })).toBeInTheDocument()
      expect(screen.getByText(/Sample website content/)).toBeInTheDocument()
      unmount()
    }
  })

  it('renders a structured academic programme for every school stage', async () => {
    const academicStages = [
      ['/school/academics/primary', 'Primary (Class I–V)', 'Strong foundations', 'Environmental Studies (EVS)'],
      ['/school/academics/middle', 'Middle School (Class VI–VIII)', 'Deeper understanding', 'Social Science'],
      ['/school/academics/secondary', 'Secondary (Class IX–X)', 'Subject mastery', 'Mathematics (Basic or Standard, where offered)'],
      ['/school/academics/senior', 'Senior Secondary (Class XI–XII)', 'Advanced learning', 'Commerce options: Accountancy, Business Studies, and Economics'],
    ] as const

    for (const [path, title, goal, subject] of academicStages) {
      const { unmount } = renderPortal(path)
      expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Learning goals for this stage' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: goal })).toBeInTheDocument()
      expect(screen.getByText('CBSE-aligned subject examples')).toBeInTheDocument()
      expect(screen.getByText(subject)).toBeInTheDocument()
      expect(screen.getByRole('navigation', { name: 'Academic stages' })).toBeInTheDocument()
      expect(screen.getByText(/Illustrative programme overview/)).toBeInTheDocument()
      unmount()
    }
  })

  it('provides a public Careers page without inventing vacancy details', async () => {
    renderPortal('/school/careers')

    expect(await screen.findByRole('heading', { name: 'Careers' })).toBeInTheDocument()
    expect(screen.getByText(/Verified school information for this section has not been added yet/)).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'School website' })).toBeInTheDocument()
  })

  it('shows a structured Contact page and clearly labels placeholder details', async () => {
    renderPortal('/school/contact')

    expect(await screen.findByRole('heading', { name: 'Contact RPS School' })).toBeInTheDocument()
    expect(screen.getByText(/Demo content only/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Visit the school' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Call the office' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Find our campus' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View location' })).toHaveAttribute(
      'href',
      'https://maps.app.goo.gl/TwzsvhhR1TEu3HBN6',
    )
    expect(screen.getByRole('link', { name: 'Start an inquiry' })).toHaveAttribute('href', '/apply')
  })

  it('renders searchable and filterable notices without inventing unpublished school notices', async () => {
    const user = userEvent.setup()
    renderPortal('/school/notices')

    expect(await screen.findByRole('heading', { name: 'School Notices' })).toBeInTheDocument()
    expect(screen.getByRole('searchbox', { name: 'Search notices' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'No notices published yet' })).toBeInTheDocument()
    expect(screen.getByText('Showing 0 of 0 notices')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'EXAMINATION' }))
    expect(screen.getByRole('button', { name: 'EXAMINATION' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('heading', { name: 'No matching notices' })).toBeInTheDocument()
  })

  it('shows the school images supplied for the public gallery', async () => {
    renderPortal('/school/gallery')

    expect(await screen.findByRole('heading', { name: 'School Gallery' })).toBeInTheDocument()
    expect(screen.getAllByRole('img')).toHaveLength(4)
  })

  it('loads published public school events without requiring sign in', async () => {
    const publicEvent: SchoolEvent = {
      id: 1,
      title: 'School Open Day',
      description: 'Meet our teachers and explore the campus.',
      starts_at: '2026-12-01T09:00:00Z',
      ends_at: '2026-12-01T12:00:00Z',
      venue: 'Main campus',
      audience: 'public',
      status: 'published',
      created_by: 1,
      reviewed_by: 2,
      rejection_reason: null,
    }
    const fetchEvents = vi.spyOn(rolePortalApi, 'publicEvents').mockResolvedValue([publicEvent])
    renderPortal('/school/events')

    expect(await screen.findByRole('heading', { name: 'School Open Day' })).toBeInTheDocument()
    expect(screen.getByText('Meet our teachers and explore the campus.')).toBeInTheDocument()
    expect(fetchEvents).toHaveBeenCalledOnce()
  })

  it('requires exactly ten digits for a new inquiry parent mobile number', async () => {
    const user = userEvent.setup()
    const createInquiry = vi.spyOn(admissionsApi.public, 'createInquiry').mockResolvedValue({
      inquiry_code: 'INQ202600010',
      status: 'PENDING',
      message: 'Inquiry submitted successfully.',
    })
    renderPortal('/apply')

    await screen.findByRole('heading', { name: 'Start an admission inquiry' })
    await user.type(screen.getByLabelText(/Student first name/), 'Taylor')
    await user.type(screen.getByLabelText(/Student last name/), 'Example')
    await user.selectOptions(screen.getByLabelText(/Gender/), 'female')
    await user.type(screen.getByLabelText(/Parent or guardian name/), 'Morgan Example')
    fireEvent.change(screen.getByLabelText(/Date of birth/), { target: { value: '2016-03-12' } })
    await user.type(screen.getByLabelText(/Parent mobile/), '987654321')
    await user.type(screen.getByLabelText(/Parent email/), 'parent@example.com')
    await user.type(screen.getByLabelText(/Residential address/), '12 North School Road')
    await user.type(screen.getByLabelText(/Last school attended/), 'Example Primary')
    await user.type(screen.getByLabelText(/Current class or grade/), 'Grade 4')
    await user.type(screen.getByLabelText(/Requested class or grade/), 'Grade 5')
    await user.click(screen.getByRole('button', { name: 'Submit inquiry' }))

    expect(await screen.findByText('Enter a 10-digit parent mobile number.')).toBeInTheDocument()
    expect(createInquiry).not.toHaveBeenCalled()
  })

  it.each(['Taylor2', 'Taylor-Example'])('rejects invalid person names such as %s', async (name) => {
    const user = userEvent.setup()
    const createInquiry = vi.spyOn(admissionsApi.public, 'createInquiry').mockResolvedValue({
      inquiry_code: 'INQ202600010',
      status: 'PENDING',
      message: 'Inquiry submitted successfully.',
    })
    renderPortal('/apply')

    await screen.findByRole('heading', { name: 'Start an admission inquiry' })
    await user.type(screen.getByLabelText(/Student first name/), name)
    await user.click(screen.getByRole('button', { name: 'Submit inquiry' }))

    expect(await screen.findByText('Use letters and spaces only.')).toBeInTheDocument()
    expect(createInquiry).not.toHaveBeenCalled()
  })

  it('replaces the inquiry form with a confirmation and lets the user start a new inquiry', async () => {
    const user = userEvent.setup()
    const createInquiry = vi.spyOn(admissionsApi.public, 'createInquiry').mockResolvedValue({
      inquiry_code: 'INQ202600010',
      status: 'PENDING',
      message: 'Inquiry submitted successfully.',
    })
    const writeText = vi.fn().mockResolvedValue(undefined)
    const share = vi.fn().mockResolvedValue(undefined)
    const navigatorMock = Object.create(navigator) as Navigator
    Object.defineProperties(navigatorMock, {
      clipboard: { configurable: true, value: { writeText } },
      share: { configurable: true, value: share },
    })
    vi.stubGlobal('navigator', navigatorMock)
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:inquiry-receipt')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    renderPortal('/apply')

    await screen.findByRole('heading', { name: 'Start an admission inquiry' })
    await user.type(screen.getByLabelText(/Student first name/), 'Taylor')
    await user.type(screen.getByLabelText(/Student middle name/), 'A')
    await user.type(screen.getByLabelText(/Student last name/), 'Example')
    await user.selectOptions(screen.getByLabelText(/Gender/), 'female')
    await user.type(screen.getByLabelText(/Parent or guardian name/), 'Morgan Example')
    fireEvent.change(screen.getByLabelText(/Date of birth/), { target: { value: '2016-03-12' } })
    await user.type(screen.getByLabelText(/Parent mobile/), '9876543210')
    await user.type(screen.getByLabelText(/Student mobile/), '9876543211')
    await user.type(screen.getByLabelText(/Parent email/), 'parent@example.com')
    await user.type(screen.getByLabelText(/Residential address/), '12 North School Road')
    await user.type(screen.getByLabelText(/Last school attended/), 'Example Primary')
    await user.type(screen.getByLabelText(/Current class or grade/), 'Grade 4')
    await user.type(screen.getByLabelText(/Requested class or grade/), 'Grade 5')
    await user.click(screen.getByRole('button', { name: 'Submit inquiry' }))

    expect(await screen.findByRole('heading', { name: 'Inquiry submitted successfully' })).toBeInTheDocument()
    expect(screen.getByText('INQ202600010')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'What happens next?' })).toBeInTheDocument()
    expect(screen.getByText('Wait for review')).toBeInTheDocument()
    expect(screen.getByText('Track updates')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: /Student first name/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Check your status' })).toHaveAttribute('href', '/application/status')
    expect(screen.getByRole('link', { name: '+91 8967558216' })).toHaveAttribute('href', 'tel:+918967558216')
    expect(screen.getByRole('link', { name: 'rpsschoolroh@gmail.com' })).toHaveAttribute('href', 'mailto:rpsschoolroh@gmail.com')
    await user.click(screen.getByRole('button', { name: 'Copy ID' }))
    expect(writeText).toHaveBeenCalledWith('INQ202600010')
    await user.click(screen.getByRole('button', { name: 'Download receipt' }))
    expect(URL.createObjectURL).toHaveBeenCalledWith(expect.any(Blob))
    expect(anchorClick).toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Share' }))
    expect(share).toHaveBeenCalledWith(expect.objectContaining({
      text: expect.stringContaining('INQ202600010'),
      url: expect.stringContaining('/application/status'),
    }))
    expect(createInquiry).toHaveBeenCalledWith(expect.objectContaining({
      first_name: 'Taylor',
      last_name: 'Example',
      date_of_birth: '2016-03-12',
      email: 'parent@example.com',
      parent_mobile: '9876543210',
      admission_for_class: 'Grade 5',
    }))

    await user.click(screen.getByRole('button', { name: 'Apply new inquiry' }))
    expect(await screen.findByRole('heading', { name: 'Start an admission inquiry' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /Student first name/ })).toHaveValue('')
    expect(screen.queryByRole('heading', { name: 'Inquiry submitted successfully' })).not.toBeInTheDocument()
  })

  it('checks status using the inquiry code and parent verification details', async () => {
    const user = userEvent.setup()
    const refreshedStatus: PublicInquiryStatus = {
      ...publicStatus,
      student_name: 'Madan sah',
      admission_for_class: '8',
      status_timeline: [
        { id: 1, from_status: null, to_status: 'PENDING', change_reason: 'Inquiry submitted', created_at: '2026-11-06T08:30:00Z' },
        { id: 2, from_status: 'PENDING', to_status: 'UNDER_REVIEW', change_reason: 'Review started', created_at: '2026-11-06T08:35:00Z' },
        { id: 3, from_status: 'UNDER_REVIEW', to_status: 'PROCESSING', change_reason: 'Processing started', created_at: '2026-11-06T08:40:00Z' },
        { id: 4, from_status: 'PROCESSING', to_status: 'INTERVIEW_SCHEDULED', change_reason: 'Interview scheduled', created_at: '2026-11-06T08:45:00Z' },
        { id: 5, from_status: 'INTERVIEW_SCHEDULED', to_status: 'INTERVIEW_PASS', change_reason: 'Interview passed', created_at: '2026-11-06T09:00:00Z' },
      ],
      latest_interview: {
        schedule_date: '2026-11-06',
        schedule_time: '21:30:00',
        location: 'RPS school, building no2',
        mode: 'ONLINE',
        result: 'SCHEDULED',
      },
    }
    const getStatus = vi.spyOn(admissionsApi.public, 'getInquiryStatus')
      .mockResolvedValueOnce(publicStatus)
      .mockResolvedValueOnce(refreshedStatus)
    renderPortal('/application/status')

    expect(await screen.findByRole('heading', { name: 'Check inquiry status' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Check inquiry status' }))
      .toHaveAttribute('href', '/application/status')
    expect(screen.getByRole('link', { name: 'Check inquiry status' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Submit admission application' }))
      .toHaveAttribute('href', '/application/submit')
    const credentialsForm = screen.getByRole('button', { name: 'Check status' }).closest('form')
    expect(credentialsForm).not.toBeNull()
    if (credentialsForm) expect(credentialsForm).toHaveClass('inquiry-credentials-form', 'items-start', 'sm:grid-cols-3')
    expect(within(screen.getByRole('navigation', { name: 'Admission services' }))
      .getAllByRole('link')
      .map((link) => link.getAttribute('href')))
      .toEqual(['/application/status', '/application/submit'])
    await user.type(screen.getByLabelText(/Inquiry code/), 'INQ202600010')
    await user.type(screen.getByLabelText(/Parent email/), 'parent@example.com')
    await user.type(screen.getByLabelText(/Parent mobile/), '9876543210')
    await user.click(screen.getByRole('button', { name: 'Check status' }))

    expect(getStatus).toHaveBeenCalled()
    expect(await screen.findByText('INQ202600010')).toBeInTheDocument()
    expect(screen.getByText('(Taylor Example · Grade 5)')).toBeInTheDocument()
    expect(screen.getByText('Interview passed')).toBeInTheDocument()
    const milestones = screen.getByRole('list', { name: 'Admission milestones' })
    expect(within(milestones).getAllByText('Completed')).toHaveLength(5)
    expect(within(milestones).getByText('Passed')).toBeInTheDocument()
    expect(getStatus).toHaveBeenCalledWith('INQ202600010', 'parent@example.com', '9876543210')
    expect(screen.getByRole('link', { name: 'Continue to admission application' })).toHaveAttribute('href', '/application/submit')
    expect(screen.getByText(/approved by school management/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Need more information or have a question?' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '+91 8967558216' })).toHaveAttribute('href', 'tel:+918967558216')
    expect(screen.getByRole('link', { name: 'rpsschoolroh@gmail.com' })).toHaveAttribute('href', 'mailto:rpsschoolroh@gmail.com')

    await user.click(screen.getByRole('button', { name: 'Refresh inquiry history' }))
    expect(await screen.findByText(/Friday, 2026-11-06 at 9:30 PM/)).toBeInTheDocument()
    expect(screen.getByText('ZOOM: RPS school, building no2 · Result: SCHEDULED')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copy Room ID' })).toBeInTheDocument()
    expect(screen.getByText('(Madan sah · Class 8)')).toBeInTheDocument()
    const history = screen.getByRole('list', { name: 'Status history' })
    expect(within(history).getByLabelText('Stage 1')).toBeInTheDocument()
    expect(within(history).getByLabelText('Stage 5')).toBeInTheDocument()
    expect(within(history).getByText('Interview passed')).toBeInTheDocument()
    expect(within(screen.getByRole('complementary', { name: 'Status tracking guidance' }))
      .queryByRole('heading', { name: 'Need a hand?' }))
      .not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Need a hand?' })).toBeInTheDocument()
    expect(getStatus).toHaveBeenCalledTimes(2)
  })

  it('does not offer document uploads from inquiry status', async () => {
    const user = userEvent.setup()
    vi.spyOn(admissionsApi.public, 'getInquiryStatus').mockResolvedValue({
      ...publicStatus,
      status: 'PROCESSING',
      admission: {
        admission_code: 'ADM202600010',
        status: 'submitted',
        documents_uploaded: 0,
        documents_required: 5,
        documents: [],
      },
    })
    renderPortal('/application/status')

    await user.type(await screen.findByLabelText(/Inquiry code/), 'INQ202600010')
    await user.type(screen.getByLabelText(/Parent email/), 'parent@example.com')
    await user.type(screen.getByLabelText(/Parent mobile/), '9876543210')
    await user.click(screen.getByRole('button', { name: 'Check status' }))

    expect(await screen.findByText('INQ202600010')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Upload missing or rejected documents' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Transfer certificate')).not.toBeInTheDocument()
  })

  it('continues a passed inquiry directly to the admission details and document form', async () => {
    const user = userEvent.setup()
    const getStatus = vi.spyOn(admissionsApi.public, 'getInquiryStatus').mockResolvedValue(publicStatus)
    vi.spyOn(admissionsApi.public, 'listAdmissionClasses').mockResolvedValue([
      { id: 7, name: 'Grade 5', section: 'A', academic_year: '2026-2027' },
    ])
    renderPortal('/application/status')

    await user.type(await screen.findByLabelText(/Inquiry code/), 'INQ202600010')
    await user.type(screen.getByLabelText(/Parent email/), 'parent@example.com')
    await user.type(screen.getByLabelText(/Parent mobile/), '9876543210')
    await user.click(screen.getByRole('button', { name: 'Check status' }))
    await user.click(await screen.findByRole('link', { name: 'Continue to admission application' }))

    expect(await screen.findByLabelText(/Student Aadhaar number/)).toBeInTheDocument()
    expect(screen.getByLabelText(/Parent \/ guardian Aadhaar number/)).toBeInTheDocument()
    expect(screen.getByLabelText(/Last-school percentage/)).toBeInTheDocument()
    expect(screen.getByLabelText(/Marks obtained at last school/)).toBeInTheDocument()
    expect(screen.getByLabelText(/Last-school student ID \/ roll number/)).toBeInTheDocument()
    expect(screen.getByLabelText('Permanent address')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Admission documents' })).toBeInTheDocument()
    expect(screen.getByLabelText(/Student Aadhaar document/)).toBeInTheDocument()
    expect(screen.getByLabelText(/Parent Aadhaar document/)).toBeInTheDocument()
    expect(getStatus).toHaveBeenCalledTimes(2)
  })

  it('shows the enrolled student ID and provides credential-verified admission letter viewing and download', async () => {
    const user = userEvent.setup()
    const enrolledStatus: PublicInquiryStatus = {
      ...publicStatus,
      status: 'ADMISSION_SUCCESS',
      admission: {
        admission_code: 'RPS00001',
        status: 'approved',
        documents_uploaded: 6,
        documents_required: 6,
        documents: [],
        student_code: 'RPS00001',
        student_name: 'Taylor Example',
        class_name: 'Grade 5',
        section: 'A',
        academic_year: '2026-2027',
        roll_number: 14,
      },
    }
    vi.spyOn(admissionsApi.public, 'getInquiryStatus').mockResolvedValue(enrolledStatus)
    const downloadLetter = vi.spyOn(admissionsApi.public, 'downloadAdmissionLetter')
      .mockResolvedValue(new Blob(['%PDF']))
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:admission-letter')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    renderPortal('/application/status')

    await user.type(await screen.findByLabelText(/Inquiry code/), 'INQ202600010')
    await user.type(screen.getByLabelText(/Parent email/), 'parent@example.com')
    await user.type(screen.getByLabelText(/Parent mobile/), '9876543210')
    await user.click(screen.getByRole('button', { name: 'Check status' }))

    expect(await screen.findByText('RPS00001')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Admission documents submitted' }))
      .toHaveAttribute('aria-valuenow', '6')
    expect(screen.getByText(/Taylor Example has been admitted to Grade 5/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'View / print admission letter' }))
    expect(await screen.findByTitle('Admission letter PDF preview')).toHaveAttribute('src', 'blob:admission-letter')
    expect(screen.getByRole('link', { name: 'Open PDF in a new tab to print' })).toHaveAttribute('href', 'blob:admission-letter')
    expect(downloadLetter).toHaveBeenCalledWith(
      'INQ202600010',
      'parent@example.com',
      '9876543210',
    )
    await user.click(screen.getByRole('button', { name: 'Download admission letter (PDF)' }))
    await waitFor(() => {
      expect(HTMLAnchorElement.prototype.click).toHaveBeenCalled()
    })
  })

  it('updates inquiry details using public parent verification', async () => {
    const user = userEvent.setup()
    const updateInquiry = vi.spyOn(admissionsApi.public, 'updateInquiry').mockResolvedValue(publicStatus)
    renderPortal('/application/update')

    expect(await screen.findByRole('heading', { name: 'Update inquiry details' })).toBeInTheDocument()
    await user.type(screen.getByLabelText(/Inquiry code/), 'INQ202600010')
    await user.type(screen.getByLabelText(/Parent email/), 'parent@example.com')
    await user.type(screen.getByLabelText(/Parent mobile/), '9876543210')
    await user.type(screen.getByLabelText(/Student first name/), 'Taylor')
    await user.click(screen.getByRole('button', { name: 'Update inquiry' }))

    expect(await screen.findByRole('heading', { name: 'Inquiry details updated' })).toBeInTheDocument()
    expect(screen.getByText('INQ202600010')).toBeInTheDocument()
    expect(screen.getByText(/Your requested changes have been submitted successfully/)).toBeInTheDocument()
    expect(screen.getByText('Student first name')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: /Parent email/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Check your status' })).toHaveAttribute('href', '/application/status')
    expect(screen.getByRole('link', { name: 'Apply new inquiry' })).toHaveAttribute('href', '/apply')
    expect(screen.getByRole('link', { name: '+91 8967558216' })).toHaveAttribute('href', 'tel:+918967558216')
    expect(screen.getByRole('link', { name: 'rpsschoolroh@gmail.com' })).toHaveAttribute('href', 'mailto:rpsschoolroh@gmail.com')
    expect(updateInquiry).toHaveBeenCalledWith(expect.objectContaining({
      inquiry_code: 'INQ202600010',
      email: 'parent@example.com',
      parent_mobile: '9876543210',
      first_name: 'Taylor',
    }))

    await user.click(screen.getByRole('link', { name: 'Apply new inquiry' }))
    expect(await screen.findByRole('heading', { name: 'Start an admission inquiry' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /Student first name/ })).toBeInTheDocument()
  })

  it('submits admission only with the public API class ID and parent credentials', async () => {
    const user = userEvent.setup()
    const listAdmissionClasses = vi.spyOn(admissionsApi.public, 'listAdmissionClasses').mockResolvedValue([
      { id: 7, name: 'Grade 5', section: 'A', academic_year: '2026-2027' },
      { id: 8, name: '6th Grade', section: 'B', academic_year: '2026-2027' },
      { id: 9, name: 'Grade 4', section: 'A', academic_year: '2025-2026' },
    ])
    const getInquiryStatus = vi.spyOn(admissionsApi.public, 'getInquiryStatus').mockResolvedValue(publicStatus)
    const submitAdmission = vi.spyOn(admissionsApi.public, 'submitAdmission').mockResolvedValue({
      admission_code: 'ADM202600010',
      status: 'submitted',
    })
    const uploadDocument = vi.spyOn(admissionsApi.public, 'uploadAdmissionDocument').mockResolvedValue({
      document_type: 'progress_report',
      verification_status: 'PENDING',
      rejection_reason: null,
      verified_at: null,
    })
    const { container } = renderPortal('/application/submit')

    expect(await screen.findByRole('heading', { name: 'Submit admission application' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Submit admission application' }))
      .toHaveAttribute('href', '/application/submit')
    expect(screen.getByRole('link', { name: 'Submit admission application' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Check inquiry status' }))
      .toHaveAttribute('href', '/application/status')
    expect(screen.getByText('Application & Document Desk')).toBeInTheDocument()
    const credentialsForm = screen.getByRole('button', { name: 'Confirm Inquiry Eligibility' }).closest('form')
    expect(credentialsForm).not.toBeNull()
    if (credentialsForm) expect(credentialsForm).toHaveClass('inquiry-credentials-form', 'items-start', 'sm:grid-cols-3')
    await user.type(screen.getByLabelText(/Inquiry code/i), 'INQ202600010')
    await user.type(screen.getByLabelText(/Parent email/i), 'parent@example.com')
    await user.type(screen.getByLabelText(/Parent mobile/i), '9876543210')
    await user.click(screen.getByRole('button', { name: 'Confirm Inquiry Eligibility' }))

    expect(await screen.findByText('Current status:')).toBeInTheDocument()
    expect(screen.getAllByText('INTERVIEW_PASS')).toHaveLength(2)
    expect(listAdmissionClasses).toHaveBeenCalled()
    expect(await screen.findByRole('region', { name: 'Admission class assignment' })).toHaveTextContent(/Student name\s*Taylor Example/)
    expect(screen.getByRole('region', { name: 'Admission class assignment' })).toHaveTextContent(/Class\s*Grade 5/)
    expect(screen.getByRole('region', { name: 'Admission class assignment' })).toHaveTextContent(/Academic year\s*Assigned by administration during enrollment/)
    expect(screen.queryByLabelText(/Grade \/ class/)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Academic year/)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Section/)).not.toBeInTheDocument()
    await user.type(screen.getByLabelText(/Student Aadhaar number/), '123456789012')
    await user.type(screen.getByLabelText(/Parent \/ guardian Aadhaar number/), '987654321098')
    await user.type(screen.getByLabelText(/Marks obtained at last school/), '450')
    await user.type(screen.getByLabelText(/Last-school percentage/), '90')
    await user.type(screen.getByLabelText(/Last-school student ID \/ roll number/), 'ROLL-12')
    for (const index of [0, 1, 2, 3]) {
      const file = new File([`file-${index}`], `${index}.pdf`, { type: 'application/pdf' })
      const fileInput = container.querySelectorAll<HTMLInputElement>('input[type="file"]')[index]
      fireEvent.change(fileInput, { target: { files: [file] } })
    }
    expect(screen.getByLabelText(/Migration certificate/)).not.toBeRequired()
    expect(screen.getByLabelText(/Character certificate/)).not.toBeRequired()
    await user.click(screen.getByRole('button', { name: 'Submit admission application' }))

    expect(await screen.findByText('Admission application submitted')).toBeInTheDocument()
    expect(submitAdmission).toHaveBeenCalledWith(expect.objectContaining({
      inquiry_code: 'INQ202600010',
      email: 'parent@example.com',
      parent_mobile: '9876543210',
      class_id: 7,
      academic_year: '2026-2027',
    }))
    expect(submitAdmission.mock.calls[0][0]).not.toHaveProperty('section')
    expect(getInquiryStatus).toHaveBeenCalledWith('INQ202600010', 'parent@example.com', '9876543210')
    expect(uploadDocument).toHaveBeenCalledTimes(4)
    expect(uploadDocument.mock.calls.map((call) => call[1]))
      .not.toContain('migration_certificate')
    expect(uploadDocument.mock.calls.map((call) => call[1]))
      .not.toContain('character_certificate')
    expect(listAdmissionClasses).toHaveBeenCalled()
  })

  it('matches a numeric requested grade to the school class catalog', async () => {
    const user = userEvent.setup()
    vi.spyOn(admissionsApi.public, 'getInquiryStatus').mockResolvedValue({
      ...publicStatus,
      admission_for_class: '9',
    })
    vi.spyOn(admissionsApi.public, 'listAdmissionClasses').mockResolvedValue([
      { id: 9, name: '9th Grade', section: 'A', academic_year: '2026-2027' },
    ])
    renderPortal('/application/submit')

    await user.type(await screen.findByLabelText(/Inquiry code/i), 'INQ202600010')
    await user.type(screen.getByLabelText(/Parent email/i), 'parent@example.com')
    await user.type(screen.getByLabelText(/Parent mobile/i), '9876543210')
    await user.click(screen.getByRole('button', { name: 'Confirm Inquiry Eligibility' }))

    const assignment = await screen.findByRole('region', { name: 'Admission class assignment' })
    expect(assignment).toHaveTextContent(/Class\s*9/)
    expect(screen.queryByRole('heading', { name: 'Available classes could not be loaded' }))
      .not.toBeInTheDocument()
  })

  it('prevents a second application and shows the review message with administration contacts', async () => {
    const user = userEvent.setup()
    const getInquiryStatus = vi.spyOn(admissionsApi.public, 'getInquiryStatus').mockResolvedValue({
      ...publicStatus,
      status: 'DOCUMENT_PENDING',
      admission: {
        admission_code: 'ADM202600010',
        status: 'submitted',
        documents_uploaded: 4,
        documents_required: 4,
        documents: [],
      },
    })
    const submitAdmission = vi.spyOn(admissionsApi.public, 'submitAdmission')
    renderPortal('/application/submit')

    await user.type(await screen.findByLabelText(/Inquiry code/i), 'INQ202600010')
    await user.type(screen.getByLabelText(/Parent email/i), 'parent@example.com')
    await user.type(screen.getByLabelText(/Parent mobile/i), '9876543210')
    await user.click(screen.getByRole('button', { name: 'Confirm Inquiry Eligibility' }))

    expect(await screen.findByText('Your admission application is under review')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Upload missing or rejected documents' })).toBeInTheDocument()
    expect(screen.getByLabelText(/Student Aadhaar document/)).toBeInTheDocument()
    expect(screen.getByLabelText(/Parent Aadhaar document/)).toBeInTheDocument()
    expect(screen.getByLabelText('Transfer certificate')).toBeInTheDocument()
    expect(screen.getByText(/already been submitted/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '+91 8967558216' })).toHaveAttribute('href', 'tel:+918967558216')
    expect(screen.getByRole('link', { name: 'rpsschoolroh@gmail.com' })).toHaveAttribute('href', 'mailto:rpsschoolroh@gmail.com')
    expect(screen.queryByRole('button', { name: 'Submit admission application' })).not.toBeInTheDocument()
    expect(submitAdmission).not.toHaveBeenCalled()
    expect(getInquiryStatus).toHaveBeenCalled()
  })

  it('shows enrollment confirmation instead of an under-review message for an enrolled student', async () => {
    const user = userEvent.setup()
    const enrolledStatus: PublicInquiryStatus = {
      ...publicStatus,
      status: 'ADMISSION_SUCCESS',
      admission: {
        admission_code: 'RPS00001',
        status: 'approved',
        documents_uploaded: 4,
        documents_required: 4,
        documents: [],
        student_code: 'RPS00001',
        student_name: 'Taylor Example',
        class_name: 'Grade 5',
        section: 'A',
        academic_year: '2026-2027',
        roll_number: 14,
      },
    }
    vi.spyOn(admissionsApi.public, 'getInquiryStatus').mockResolvedValue(enrolledStatus)
    renderPortal('/application/submit')

    await user.type(await screen.findByLabelText(/Inquiry code/i), 'INQ202600010')
    await user.type(screen.getByLabelText(/Parent email/i), 'parent@example.com')
    await user.type(screen.getByLabelText(/Parent mobile/i), '9876543210')
    await user.click(screen.getByRole('button', { name: 'Confirm Inquiry Eligibility' }))

    expect(await screen.findByText('Enrollment confirmed')).toBeInTheDocument()
    expect(screen.getByText(/Taylor Example has been enrolled in Grade 5, Section A for 2026-2027/)).toBeInTheDocument()
    expect(screen.getByText('RPS00001', { selector: 'strong' })).toBeInTheDocument()
    expect(screen.getByText('14', { selector: 'strong' })).toBeInTheDocument()
    expect(screen.queryByText('Your admission application is under review')).not.toBeInTheDocument()
    expect(screen.queryByText('Upload missing or rejected documents')).not.toBeInTheDocument()
  })

  it('does not show class selection until the school records an interview pass', async () => {
    const user = userEvent.setup()
    const pendingInquiry = { ...publicStatus, status: 'PENDING' }
    const getInquiryStatus = vi.spyOn(admissionsApi.public, 'getInquiryStatus')
      .mockResolvedValue(pendingInquiry)
    const listAdmissionClasses = vi.spyOn(admissionsApi.public, 'listAdmissionClasses')
      .mockResolvedValue([{ id: 7, name: 'Grade 5', section: 'A', academic_year: '2026-2027' }])
    renderPortal('/application/submit')

    await user.type(await screen.findByLabelText(/Inquiry code/i), 'INQ202600010')
    await user.type(screen.getByLabelText(/Parent email/i), 'parent@example.com')
    await user.type(screen.getByLabelText(/Parent mobile/i), '9876543210')
    await user.click(screen.getByRole('button', { name: 'Confirm Inquiry Eligibility' }))

    expect(await screen.findByText('Admission application is not ready yet')).toBeInTheDocument()
    expect(screen.queryByLabelText(/Academic year/)).not.toBeInTheDocument()
    expect(getInquiryStatus).toHaveBeenCalled()
    expect(listAdmissionClasses).not.toHaveBeenCalled()
  })
})
