import { useEffect, useRef, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import {
  ArrowRight,
  BellRing,
  BookOpen,
  BookOpenCheck,
  Blocks,
  CalendarDays,
  Clock3,
  GraduationCap,
  Globe,
  Images,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Search,
  Sparkles,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { SchoolScene } from '@/components/illustrations/school-scene'
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/async-state'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { rolePortalApi } from '@/features/school/role-portal-api'
import { toApiError } from '@/lib/api/api-error'
import {
  AboutSchoolInformation,
  AcademicProgrammeInformation,
} from './public-school-information'
import { academicStageContent } from './public-academic-stages'
import { PublicNavDropdown } from './public-nav-dropdown'
import { aboutPages, academicPages } from './public-school-pages'
import campusCelebration from '../../../images/Gemini_Generated_Image_udg88judg88judg8.jpg'
import culturalCelebration from '../../../images/Gemini_Generated_Image_leiba8leiba8leib.jpg'
import schoolCampus from '../../../images/Gemini_Generated_Image_gxwj6egxwj6egxwj.jpg'
import schoolFunction from '../../../images/Gemini_Generated_Image_exo84aexo84aexo8.jpg'

const noticeCategories = [
  'ALL',
  'GENERAL',
  'ACADEMIC',
  'EXAMINATION',
  'ADMISSION',
  'EVENT',
  'HOLIDAY',
  'CIRCULAR',
] as const

const galleryImages = [
  { src: campusCelebration, alt: 'RPS school entrance decorated for a school celebration' },
  { src: culturalCelebration, alt: 'Students in cultural dress at the school entrance' },
  { src: schoolCampus, alt: 'Students arriving at the RPS school campus' },
  { src: schoolFunction, alt: 'Students attending a school function' },
]

const academicStageIcons = [Blocks, Globe, BookOpenCheck, GraduationCap]
const academicStageIconTones = [
  'bg-amber-50 text-amber-700',
  'bg-emerald-50 text-emerald-700',
  'bg-sky-50 text-sky-700',
  'bg-violet-50 text-violet-700',
]
const academicStageBadgeTones = [
  'bg-amber-50 text-amber-800',
  'bg-emerald-50 text-emerald-800',
  'bg-sky-50 text-sky-800',
  'bg-violet-50 text-violet-800',
]

const schoolMapUrl = 'https://maps.app.goo.gl/TwzsvhhR1TEu3HBN6'

const frequentlyAskedQuestions = [
  {
    question: 'When was the school established?',
    answer:
      'RPS School Roh was established with a dedicated vision to bring modern, value-driven, and student-centered education to families in Roh and the surrounding Nawada region.',
  },
  {
    question: 'What is the age criteria for admission to Nursery?',
    answer:
      'Children seeking admission to Nursery should typically be 3+ years of age as of March 31 of the academic session year, in alignment with NEP foundational stage guidelines.',
  },
  {
    question: 'What is the student-teacher ratio and the maximum number of students in a class?',
    answer:
      'We maintain a supportive student-teacher ratio of approximately 25:1 with capped classroom sizes so every learner receives individualized mentorship, feedback, and encouragement.',
  },
  {
    question: 'What is the method of teaching in the preschool?',
    answer:
      'Our preschool follows an experiential, play-way, and Montessori-inspired methodology blending storytelling, music, tactile learning kits, art, and outdoor sensory play.',
  },
  {
    question: 'What sporting activities does the school offer?',
    answer:
      'Students enjoy structured physical education including athletics, cricket, football, badminton, kho-kho, kabaddi, yoga, and indoor chess & carrom tournaments.',
  },
]

const lightLinkClass =
  'whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-teal-50 hover:text-teal-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700'

const darkLinkClass =
  'whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium text-white/90 transition-colors hover:bg-white/10 hover:text-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300'

export function PublicHeaderActions() {
  return (
    <div className="flex shrink-0 items-center gap-3">
      <Link
        aria-label="Admissions 2026–27, submit admission application"
        className="hidden items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/20 px-3.5 py-1.5 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300 md:inline-flex"
        to="/application/submit"
      >
        <span aria-hidden="true" className="relative flex size-1.5">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex size-1.5 rounded-full bg-emerald-400" />
        </span>
        Admissions 2026–27
      </Link>
      <PublicNavDropdown
        align="right"
        items={[
          { label: 'Sign in', to: '/login' },
          { label: 'Sign up as a New Student', to: '/student/register' },
        ]}
        label="Sign in"
        triggerClassName="rounded-full border border-white/15 bg-white/10 text-xs font-semibold text-white hover:bg-white/20"
      />
    </div>
  )
}

export function PublicSchoolNavigation({
  variant = 'light',
  showInquiryMenu = true,
}: {
  variant?: 'light' | 'dark'
  showInquiryMenu?: boolean
}) {
  const linkClass = variant === 'dark' ? darkLinkClass : lightLinkClass
  const activeClass =
    variant === 'dark'
      ? 'bg-amber-300 font-semibold text-slate-950 hover:bg-amber-200 hover:text-slate-950'
      : 'bg-teal-50 font-semibold text-teal-900'
  const dropdownTriggerClass =
    variant === 'dark'
      ? 'text-white/90 hover:bg-white/10 hover:text-amber-100'
      : 'text-slate-700 hover:bg-teal-50 hover:text-teal-950'
  const activeLinkClass = ({ isActive }: { isActive: boolean }) => `${linkClass} ${isActive ? activeClass : ''}`

  return (
    <nav
      aria-label="School website"
      className="flex min-w-0 flex-wrap items-center gap-1 py-1"
    >
      <NavLink className={activeLinkClass} end to="/school/home">Home</NavLink>
      <PublicNavDropdown
        items={aboutPages.map(({ label, path }) => ({ label, to: path }))}
        label="About"
        triggerClassName={dropdownTriggerClass}
      />
      <PublicNavDropdown
        items={academicPages.map(({ label, path }) => ({ label, to: path }))}
        label="Academics"
        triggerClassName={dropdownTriggerClass}
      />
      {showInquiryMenu ? (
        <PublicNavDropdown
          align="right"
          items={[
            { label: 'New inquiry', to: '/apply' },
            { label: 'Check inquiry status', to: '/application/status' },
            { label: 'Update inquiry details', to: '/application/update' },
            { label: 'Student Admission', to: '/application/submit' },
          ]}
          label="Inquiry"
          triggerClassName={dropdownTriggerClass}
        />
      ) : null}
      <NavLink className={activeLinkClass} to="/school/gallery">Gallery</NavLink>
      <NavLink className={activeLinkClass} to="/school/notices">Notices</NavLink>
      <NavLink className={activeLinkClass} to="/school/events">Events</NavLink>
      <NavLink className={activeLinkClass} to="/school/careers">Careers</NavLink>
      <NavLink className={activeLinkClass} to="/school/contact">Contact</NavLink>
    </nav>
  )
}

export function PublicSchoolPage({ title }: { title: string }) {
  const [noticeCategory, setNoticeCategory] = useState<(typeof noticeCategories)[number]>('ALL')
  const [noticeSearch, setNoticeSearch] = useState('')
  const noticeCount = 0
  const visibleNoticeCount = 0

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-amber-300/30 bg-gradient-to-r from-slate-950 via-teal-950 to-slate-950 text-white shadow-lg shadow-slate-950/10">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-3 sm:px-6 sm:py-4">
          <div className="flex items-center justify-between gap-4">
            <Link
              className="group flex min-w-0 items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-300"
              to="/school/home"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-amber-200/30 bg-amber-300 text-slate-950 shadow-md shadow-black/20 transition-transform group-hover:scale-105 sm:size-12">
                <GraduationCap aria-hidden="true" className="size-6 sm:size-7" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xl font-bold tracking-tight text-white sm:text-2xl">RPS School Roh</span>
                <span className="mt-0.5 block text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-teal-100/80 sm:text-xs">
                  School website
                </span>
              </span>
            </Link>
            <PublicHeaderActions />
          </div>
          <PublicSchoolNavigation variant="dark" />
        </div>
      </header>
      <main className={title === 'Home' ? 'w-full' : 'animate-enter mx-auto grid min-h-[55vh] w-full max-w-6xl content-center gap-5 px-4 py-10 sm:px-6'}>
        {title === 'Home' ? <PublicHomePage /> : title === 'Contact' ? <DemoContactPage /> : title === 'Events' ? <PublicEventsPage /> : title === 'Notices' ? (
          <section aria-labelledby="school-page-title" className="w-full">
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-teal-950 to-slate-900 px-6 py-10 text-white shadow-xl shadow-slate-900/15 sm:px-10 sm:py-12">
              <div aria-hidden="true" className="absolute -right-10 -top-20 size-64 rounded-full border border-white/10" />
              <div aria-hidden="true" className="absolute -right-2 -top-12 size-48 rounded-full border border-white/10" />
              <div className="relative max-w-3xl">
                <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-teal-100">
                  <BellRing aria-hidden="true" className="size-4" />
                  Notice Board
                </p>
                <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl" id="school-page-title">
                  School Notices
                </h1>
                <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-200 sm:text-base">
                  Stay updated with the latest announcements, circulars and academic notices from RPS School.
                </p>
              </div>
            </div>

            <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
              <label className="flex min-h-11 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 focus-within:border-teal-500 focus-within:ring-2 focus-within:ring-teal-500/20">
                <Search aria-hidden="true" className="size-4 shrink-0 text-slate-500" />
                <span className="sr-only">Search notices</span>
                <input
                  className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-500"
                  onChange={(event) => setNoticeSearch(event.target.value)}
                  placeholder="Search notices..."
                  type="search"
                  value={noticeSearch}
                />
              </label>
              <div aria-label="Filter notices by category" className="mt-4 flex gap-2 overflow-x-auto pb-1" role="group">
                {noticeCategories.map((category) => (
                  <button
                    aria-pressed={noticeCategory === category}
                    className={`min-h-9 shrink-0 rounded-full border px-4 text-xs font-semibold tracking-wide transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
                      noticeCategory === category
                        ? 'border-teal-800 bg-teal-800 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-900'
                    }`}
                    key={category}
                    onClick={() => setNoticeCategory(category)}
                    type="button"
                  >
                    {category}
                  </button>
                ))}
              </div>
            </div>

            <div aria-live="polite" className="mt-6">
              {visibleNoticeCount === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
                  <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-800">
                    <BellRing aria-hidden="true" className="size-6" />
                  </span>
                  <h2 className="mt-4 text-lg font-semibold text-slate-900">
                    {noticeSearch || noticeCategory !== 'ALL' ? 'No matching notices' : 'No notices published yet'}
                  </h2>
                  <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-600">
                    {noticeSearch || noticeCategory !== 'ALL'
                      ? 'Try another search term or choose a different category.'
                      : 'Official school announcements and circulars will appear here when they are published.'}
                  </p>
                </div>
              ) : null}
              <p className="mt-4 text-center text-xs text-slate-500">
                Showing {visibleNoticeCount} of {noticeCount} notices
              </p>
            </div>
          </section>
        ) : title === 'Gallery' ? (
          <section aria-labelledby="school-page-title" className="w-full">
            <p className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.16em] text-teal-700">
              <Images aria-hidden="true" className="size-4" />
              Moments at RPS
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950" id="school-page-title">School Gallery</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
              A glimpse of campus life and school celebrations.
            </p>
            <div className="mt-7 grid gap-4 sm:grid-cols-2">
              {galleryImages.map((image, index) => (
                <figure className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-md shadow-slate-900/5" key={image.src}>
                  <img
                    alt={image.alt}
                    className="aspect-[16/10] w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    loading={index > 1 ? 'lazy' : 'eager'}
                    src={image.src}
                  />
                </figure>
              ))}
            </div>
            <p className="mt-4 text-xs text-slate-500">School images provided for the RPS website.</p>
          </section>
        ) : aboutPages.some(({ label }) => label === title) ? (
          <AboutSchoolInformation title={title} />
        ) : academicPages.some(({ label }) => label === title) ? (
          <AcademicProgrammeInformation title={title} />
        ) : (
          <section aria-labelledby="school-page-title" className="max-w-3xl rounded-2xl border border-teal-100 bg-white p-8 shadow-lg shadow-slate-900/5">
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-teal-700">RPS School</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950" id="school-page-title">
              {title}
            </h1>
            <p className="mt-4 text-base leading-7 text-slate-600">
              Verified school information for this section has not been added yet.
            </p>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              Please check back later or contact the school office for current information.
            </p>
            <Link
              className="mt-6 inline-flex min-h-10 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm shadow-teal-900/20 transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              to="/apply"
            >
              Start an admission inquiry
            </Link>
          </section>
        )}
      </main>
      <footer className="border-t border-border bg-white px-4 py-5 text-center text-xs text-muted-foreground">
        RPS School
      </footer>
    </div>
  )
}

function PublicHomePage() {
  const contentRef = useRef<HTMLDivElement>(null)
  const [selectedStageLabel, setSelectedStageLabel] = useState<string | null>(null)
  const [showAlumniPreview, setShowAlumniPreview] = useState(false)
  const selectedStage = selectedStageLabel ? academicStageContent[selectedStageLabel] : null
  const selectedStagePath = academicPages.find(({ label }) => label === selectedStageLabel)?.path

  useEffect(() => {
    const root = contentRef.current
    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    if (!root || prefersReducedMotion || typeof IntersectionObserver === 'undefined') return

    const targets = root.querySelectorAll<HTMLElement>('[data-scroll-reveal]')
    if (!targets.length) return

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return
        entry.target.classList.add('is-visible')
        observer.unobserve(entry.target)
      })
    }, { rootMargin: '0px 0px -32px 0px', threshold: 0.12 })

    root.classList.add('scroll-motion-ready')
    targets.forEach((target) => observer.observe(target))
    return () => observer.disconnect()
  }, [])

  return (
    <div className="public-home" ref={contentRef}>
      <section className="public-home-hero animate-enter relative isolate grid min-h-[600px] items-center overflow-hidden sm:min-h-[640px]">
        <div aria-hidden="true" className="public-home-hero-doodles absolute inset-0 z-0 overflow-hidden">
          <Pencil className="public-home-doodle public-home-doodle-float absolute left-[5%] top-16 size-14 text-amber-500 sm:size-20" />
          <Sparkles className="public-home-doodle public-home-doodle-twinkle absolute right-[8%] top-24 size-9 text-sky-600 sm:size-12" />
          <BookOpen className="public-home-doodle public-home-doodle-float-reverse absolute bottom-12 left-[9%] hidden size-16 text-emerald-700 sm:block" />
          <GraduationCap className="public-home-doodle public-home-doodle-float absolute bottom-12 right-[8%] hidden size-16 text-blue-900 sm:block" />
          <Sparkles className="public-home-doodle public-home-doodle-twinkle absolute bottom-28 right-[42%] size-7 text-rose-400" />
        </div>
        <div aria-hidden="true" className="public-home-hero-orbit public-home-hero-orbit-one" />
        <div aria-hidden="true" className="public-home-hero-orbit public-home-hero-orbit-two" />
        <div className="relative z-10 mx-auto grid w-full max-w-6xl items-center gap-10 px-5 py-14 sm:px-8 sm:py-16 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-12 lg:px-10 lg:py-20">
          <div className="max-w-2xl">
            <p className="public-home-eyebrow">
              <Sparkles aria-hidden="true" className="size-4" />
              Welcome to RPS School Roh
            </p>
            <h1 className="mt-5 text-4xl font-bold leading-tight tracking-tight text-slate-950 sm:text-5xl lg:text-6xl">
              Welcome to RPS School
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-slate-700 sm:text-lg sm:leading-8">
              A welcoming school community where students are encouraged to learn, discover their strengths, and prepare for the future.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white shadow-lg shadow-slate-950/15 transition-all hover:-translate-y-0.5 hover:bg-teal-900 hover:shadow-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-800"
                to="/apply"
              >
                Start an inquiry <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
              <a
                className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-slate-300 bg-white/80 px-5 text-sm font-semibold text-slate-800 shadow-sm backdrop-blur-sm transition-colors hover:border-teal-400 hover:bg-white hover:text-teal-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                href="#about-rps"
              >
                Explore our school
              </a>
            </div>
            <div className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-xs font-semibold text-slate-600 sm:text-sm">
              <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className="size-2 rounded-full bg-teal-500" />
                Learn with confidence
              </span>
              <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className="size-2 rounded-full bg-amber-500" />
                Grow with purpose
              </span>
            </div>
          </div>
          <div className="public-home-scene-wrap relative mx-auto w-full max-w-[34rem] lg:ml-auto">
            <div className="public-home-scene-card relative overflow-hidden rounded-[2rem] border border-white/70 p-3 shadow-2xl shadow-teal-950/15 sm:p-5">
              <div aria-hidden="true" className="absolute inset-4 rounded-[1.5rem] border border-white/50" />
              <SchoolScene className="school-scene-float relative z-10 block w-full drop-shadow-lg" />
            </div>
            <div className="public-home-scene-note mt-4 flex w-fit max-w-full items-center gap-3 rounded-2xl border border-white/80 bg-white/95 px-4 py-3 shadow-xl shadow-slate-900/10 sm:ml-auto">
              <span className="flex size-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <GraduationCap aria-hidden="true" className="size-5" />
              </span>
              <span>
                <span className="block text-xs font-bold text-slate-900">A place to learn and grow</span>
                <span className="mt-0.5 block text-[11px] text-slate-600">Discover the RPS community</span>
              </span>
            </div>
          </div>
        </div>
        <div aria-hidden="true" className="absolute bottom-0 left-0 z-10 h-1.5 w-full bg-gradient-to-r from-amber-400 via-teal-500 to-sky-500" />
      </section>

      <section data-scroll-reveal className="bg-white/75 px-5 py-16 sm:px-8 sm:py-20" id="about-rps">
        <div className="mx-auto grid max-w-6xl items-center gap-9 md:grid-cols-2 md:gap-14">
          <div className="relative">
            <div className="public-home-floating-badge absolute -left-2 -top-4 z-10 flex items-center gap-2 rounded-2xl border border-amber-200 bg-white px-3 py-2 shadow-lg shadow-slate-900/10 sm:-left-4 sm:px-3.5">
              <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-xl bg-amber-100 text-sm font-bold text-amber-700">★</span>
              <span>
                <span className="block text-[11px] font-extrabold text-slate-900">Holistic Learning</span>
                <span className="block text-[10px] text-slate-500">Values &amp; Creativity</span>
              </span>
            </div>
            <div className="overflow-hidden rounded-3xl shadow-xl shadow-slate-900/10">
              <img
                alt="Students taking part in a cultural celebration at RPS School"
                className="aspect-[4/3] w-full object-cover"
                loading="lazy"
                src={culturalCelebration}
              />
            </div>
            <div className="public-home-scene-note absolute -bottom-4 -right-2 z-10 inline-flex items-center gap-2.5 rounded-2xl border border-teal-700/40 bg-slate-950 px-4 py-3 text-white shadow-xl shadow-slate-900/15 sm:-right-4">
              <span aria-hidden="true" className="size-2.5 rounded-full bg-emerald-400" />
              <span className="text-xs font-bold">Vibrant Campus Life</span>
            </div>
          </div>
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-teal-700">Welcome to RPS</p>
            <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-tight text-slate-950 sm:text-4xl">
              Learning, growth, and a sense of belonging
            </h2>
            <p className="mt-4 text-base leading-7 text-slate-600">
              Discover the people, learning opportunities, and school life that make RPS School a place to grow.
            </p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <span className="rounded-full border border-amber-200 bg-amber-50 px-3.5 py-1.5 text-xs font-bold text-amber-800">✦ Joyful Classrooms</span>
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-bold text-emerald-800">✦ Dedicated Mentors</span>
              <span className="rounded-full border border-sky-200 bg-sky-50 px-3.5 py-1.5 text-xs font-bold text-sky-800">✦ Cultural &amp; Sports Spirit</span>
            </div>
            <Link
              className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-lg border border-teal-800 px-4 text-sm font-semibold text-teal-900 transition-colors hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
              to="/school/about/about-rps"
            >
              Discover RPS <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
        </div>
      </section>

      <section data-scroll-reveal className="bg-sky-50/45 px-5 py-16 sm:px-8 sm:py-20">
        <div className="mx-auto max-w-6xl">
          <div className="max-w-3xl">
            <p className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.16em] text-teal-700">
              <BookOpen aria-hidden="true" className="size-4" />
              Academic programmes
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">A pathway for every stage</h2>
            <p className="mt-3 text-base leading-7 text-slate-600">
              Explore the school’s academic stages. Subject and programme details will be published as verified school information becomes available.
            </p>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {academicPages.map(({ label, path }, index) => {
              const StageIcon = academicStageIcons[index] ?? BookOpen
              return (
                <button
                  aria-haspopup="dialog"
                  aria-label={`Explore ${label} stage`}
                  className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 text-left shadow-sm transition-all hover:-translate-y-1 hover:border-teal-300 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 sm:p-7"
                  key={path}
                  onClick={() => setSelectedStageLabel(label)}
                  type="button"
                >
                  <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-teal-700 to-amber-400" />
                  <div className="flex items-start justify-between gap-4">
                    <span className={`flex size-12 shrink-0 items-center justify-center rounded-2xl ${academicStageIconTones[index] ?? 'bg-teal-50 text-teal-800'}`}>
                      <StageIcon aria-hidden="true" className="size-6" strokeWidth={1.8} />
                    </span>
                    <span className={`rounded-full px-3 py-1 text-[11px] font-extrabold tracking-wider ${academicStageBadgeTones[index] ?? 'bg-slate-100 text-slate-700'}`}>
                      STAGE {index + 1}
                    </span>
                  </div>
                  <h3 className="mt-5 text-lg font-semibold text-slate-950">{label.replace(/\s\(.*\)/, '')}</h3>
                  <p className="mt-1 text-xs font-semibold text-teal-800">{academicStageContent[label]?.classes}</p>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{academicStageContent[label]?.introduction}</p>
                  <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-teal-800">
                    Explore this stage <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-1" />
                  </span>
                </button>
              )
            })}
          </div>
          <Dialog
            onOpenChange={(open) => {
              if (!open) setSelectedStageLabel(null)
            }}
            open={selectedStage !== null}
          >
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
              {selectedStage && selectedStageLabel ? (
                <>
                  <DialogHeader>
                    <span className="w-fit rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-900">
                      STAGE {academicPages.findIndex(({ label }) => label === selectedStageLabel) + 1}
                    </span>
                    <DialogTitle className="text-2xl font-bold text-slate-950">
                      {selectedStageLabel.replace(/\s\(.*\)/, '')}
                    </DialogTitle>
                    <p className="text-sm font-semibold text-teal-800">{selectedStage.classes}</p>
                    <DialogDescription className="leading-6">{selectedStage.introduction}</DialogDescription>
                  </DialogHeader>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                      <h3 className="text-sm font-bold text-slate-950">Key learning highlights</h3>
                      <ul className="mt-3 space-y-3">
                        {selectedStage.learningGoals.map(({ title, description }) => (
                          <li className="flex items-start gap-2.5 text-sm" key={title}>
                            <span aria-hidden="true" className="mt-0.5 text-emerald-700">✓</span>
                            <span>
                              <strong className="block text-slate-900">{title}</strong>
                              <span className="mt-0.5 block leading-5 text-slate-600">{description}</span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    </section>
                    <section className="rounded-2xl border border-teal-100 bg-teal-50/70 p-4">
                      <h3 className="text-sm font-bold text-slate-950">CBSE-aligned subject examples</h3>
                      <ul className="mt-3 space-y-2">
                        {selectedStage.subjectExamples.map((subject) => (
                          <li className="flex items-start gap-2 text-sm leading-5 text-slate-700" key={subject}>
                            <span aria-hidden="true" className="mt-0.5 text-teal-700">✦</span>
                            {subject}
                          </li>
                        ))}
                      </ul>
                    </section>
                  </div>
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-950">
                    These are representative CBSE-aligned examples, not a confirmed RPS subject list. Language choices, electives, and combinations vary by grade and school.
                  </p>
                  <DialogFooter className="flex-col-reverse sm:flex-row">
                    {selectedStagePath ? (
                      <Link
                        className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                        to={selectedStagePath}
                      >
                        View full stage details
                      </Link>
                    ) : null}
                    <Link
                      className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-amber-400 px-4 text-sm font-semibold text-slate-950 hover:bg-amber-300"
                      to="/apply"
                    >
                      Inquire for this stage <ArrowRight aria-hidden="true" className="size-4" />
                    </Link>
                  </DialogFooter>
                </>
              ) : null}
            </DialogContent>
          </Dialog>
        </div>
      </section>

      <section data-scroll-reveal className="bg-white/40 px-5 py-16 sm:px-8 sm:py-20">
        <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-2">
          <HomeNotices />
          <HomeEvents />
        </div>
      </section>

      <section data-scroll-reveal className="bg-slate-950 px-5 py-16 text-white sm:px-8 sm:py-20">
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.16em] text-amber-300">
                <Images aria-hidden="true" className="size-4" /> Campus gallery
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Life at RPS</h2>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">
                A few glimpses of campus life and school celebrations.
              </p>
            </div>
            <Link className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/30 px-4 text-sm font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white" to="/school/gallery">
              View gallery <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {galleryImages.slice(0, 3).map((image) => (
              <Link className="group overflow-hidden rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300" key={image.src} to="/school/gallery">
                <img
                  alt={image.alt}
                  className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  loading="lazy"
                  src={image.src}
                />
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="school-faq-title" className="bg-white/80 px-5 py-16 sm:px-8 sm:py-20" data-scroll-reveal>
        <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <div>
            <p className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.16em] text-teal-700">
              <span aria-hidden="true" className="h-0.5 w-5 rounded-full bg-amber-400" />
              Helpful information
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl" id="school-faq-title">
              Frequently Asked Questions
            </h2>
            <p className="mt-3 max-w-lg text-sm leading-6 text-slate-600">
              If you have questions beyond these quick answers, please reach out directly. We are happy to share current admissions and campus details.
            </p>
            <Link
              className="mt-5 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-teal-800 hover:text-teal-950"
              to="/school/contact"
            >
              Contact the school <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
            <div aria-hidden="true" className="mt-4 flex justify-center sm:justify-start">
              <svg className="school-scene-float size-40" fill="none" viewBox="0 0 180 180" xmlns="http://www.w3.org/2000/svg">
                <circle cx="90" cy="95" r="66" fill="#ECFDF5" />
                <rect x="34" y="138" width="112" height="16" rx="6" fill="#FBBF24" stroke="#0B192C" strokeWidth="2.5" />
                <rect x="44" y="122" width="92" height="16" rx="6" fill="#38BDF8" stroke="#0B192C" strokeWidth="2.5" />
                <ellipse cx="90" cy="92" rx="32" ry="34" fill="#0F766E" stroke="#0B192C" strokeWidth="2.5" />
                <ellipse cx="90" cy="98" rx="20" ry="22" fill="#FEF3C7" />
                <path d="M62 66 72 54 78 66M118 66 108 54 102 66" fill="#0F766E" stroke="#0B192C" strokeLinejoin="round" strokeWidth="2.5" />
                <circle cx="78" cy="80" r="11" fill="white" stroke="#0B192C" strokeWidth="2.5" />
                <circle cx="102" cy="80" r="11" fill="white" stroke="#0B192C" strokeWidth="2.5" />
                <path d="M89 80h2" stroke="#0B192C" strokeWidth="2.5" />
                <circle cx="78" cy="80" r="4" fill="#0B192C" />
                <circle cx="102" cy="80" r="4" fill="#0B192C" />
                <path d="M86 88h8l-4 8-4-8Z" fill="#F59E0B" stroke="#0B192C" strokeWidth="2" />
                <g className="public-home-doodle-float">
                  <circle cx="142" cy="46" r="16" fill="#F59E0B" stroke="#0B192C" strokeWidth="2.2" />
                  <text x="142" y="52" fill="#0B192C" fontFamily="sans-serif" fontSize="18" fontWeight="800" textAnchor="middle">?</text>
                </g>
              </svg>
            </div>
          </div>
          <div className="space-y-3" id="faqAccordion">
            {frequentlyAskedQuestions.map(({ question, answer }) => (
              <details className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-colors hover:border-amber-300" key={question}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-slate-900 marker:content-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700 sm:text-base">
                  {question}
                  <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xl font-normal text-slate-900 transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mx-5 border-t border-slate-100 py-4 text-xs leading-6 text-slate-600 sm:text-sm">
                  {answer}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="school-location-title" className="bg-teal-50 px-5 py-14 sm:px-8" data-scroll-reveal>
        <div className="mx-auto flex max-w-5xl flex-col items-start justify-between gap-5 rounded-3xl border border-teal-100 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:p-8">
          <div className="flex items-start gap-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-teal-100 text-teal-900">
              <svg aria-hidden="true" className="school-bus-motion size-12" fill="none" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
                <path d="M46 10a8 8 0 0 0-8 8c0 6 8 13 8 13s8-7 8-13a8 8 0 0 0-8-8Z" fill="#EF4444" stroke="#0B192C" strokeWidth="2" />
                <circle cx="46" cy="18" r="2.5" fill="white" />
                <rect x="8" y="30" width="38" height="18" rx="4" fill="#FBBF24" stroke="#0B192C" strokeWidth="2" />
                <rect x="13" y="34" width="7" height="6" rx="1.5" fill="#E0F2FE" stroke="#0B192C" strokeWidth="1.5" />
                <rect x="23" y="34" width="7" height="6" rx="1.5" fill="#E0F2FE" stroke="#0B192C" strokeWidth="1.5" />
                <rect x="33" y="34" width="8" height="6" rx="1.5" fill="#E0F2FE" stroke="#0B192C" strokeWidth="1.5" />
                <circle cx="17" cy="49" r="4" fill="#1E293B" />
                <circle cx="37" cy="49" r="4" fill="#1E293B" />
              </svg>
            </span>
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.14em] text-teal-800">VISIT US</p>
              <h2 className="mt-1 text-xl font-semibold text-slate-950" id="school-location-title">Find our school</h2>
              <p className="mt-1 text-sm leading-6 text-slate-600">View the school location and get directions before you visit RPS School, Roh.</p>
            </div>
          </div>
          <a
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-teal-900 px-4 text-sm font-semibold text-white transition-colors hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            href={schoolMapUrl}
            rel="noopener noreferrer"
            target="_blank"
          >
            Open directions <ArrowRight aria-hidden="true" className="size-4" />
          </a>
        </div>
      </section>

      <section className="bg-gradient-to-r from-teal-900 to-slate-900 px-5 py-14 text-white sm:px-8" data-scroll-reveal>
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.14em] text-teal-200">Admissions</p>
            <h2 className="mt-2 text-2xl font-semibold sm:text-3xl">Take the first step with RPS School</h2>
            <p className="mt-2 text-sm leading-6 text-slate-200">Send an inquiry to begin the admission conversation.</p>
          </div>
          <Link className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-lg bg-amber-400 px-5 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200" to="/apply">
            Start an inquiry <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </section>

      <section aria-labelledby="school-alumni-title" className="bg-slate-50 px-5 py-16 sm:px-8 sm:py-20" data-scroll-reveal>
        <div className="mx-auto max-w-5xl">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.16em] text-teal-700">
              <span aria-hidden="true" className="h-0.5 w-5 rounded-full bg-amber-400" />
              Our community
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl" id="school-alumni-title">
              Our Alumni
            </h2>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              Stories from our alumni community will be shared here as it is published within the portal.
            </p>
          </div>
          <div className="mt-8" id="alumni-spotlight-preview">
            {!showAlumniPreview ? (
              <div className="flex flex-col items-center rounded-3xl border border-slate-200 bg-gradient-to-br from-slate-50 via-amber-50/50 to-emerald-50/60 px-6 py-8 text-center sm:px-10">
                <svg
                  aria-hidden="true"
                  className="school-scene-float mb-3 h-20 w-24"
                  fill="none"
                  viewBox="0 0 120 90"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <g transform="rotate(-14 38 35)">
                    <path d="m38 18 24 10-24 10-24-10 24-10Z" fill="#0B192C" />
                    <path d="M24 33v9c0 4 6 7 14 7s14-3 14-7v-9" fill="#1E3A8A" />
                    <path d="M58 30v13" stroke="#F59E0B" strokeWidth="2.5" />
                  </g>
                  <g transform="rotate(16 84 32)">
                    <path d="m84 15 24 10-24 10-24-10 24-10Z" fill="#065F46" />
                    <path d="M70 30v9c0 4 6 7 14 7s14-3 14-7v-9" fill="#0F766E" />
                    <path d="M104 27v13" stroke="#FBBF24" strokeWidth="2.5" />
                  </g>
                  <circle cx="60" cy="14" r="3" fill="#F59E0B" />
                  <circle cx="20" cy="58" r="2.5" fill="#38BDF8" />
                  <circle cx="102" cy="60" r="2.5" fill="#EC4899" />
                </svg>
                <p className="text-xs font-semibold text-slate-600 sm:text-sm">
                  Verified alumni stories will appear here as they are made available.
                </p>
                <button
                  aria-controls="alumni-spotlight-preview"
                  aria-expanded={false}
                  className="mt-3 inline-flex min-h-9 items-center rounded-full border border-slate-200 bg-white px-4 text-xs font-bold text-slate-900 shadow-sm transition-colors hover:bg-amber-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                  onClick={() => setShowAlumniPreview(true)}
                  type="button"
                >
                  Preview Alumni Spotlight
                </button>
              </div>
            ) : (
              <div aria-live="polite" className="rounded-3xl border border-emerald-200 bg-emerald-50/60 p-6 sm:p-8">
                <div className="flex items-start gap-4">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-emerald-800 text-amber-200">
                    <GraduationCap aria-hidden="true" className="size-6" />
                  </span>
                  <div>
                    <h3 className="font-semibold text-slate-950">Alumni spotlight</h3>
                    <p className="mt-1 text-sm leading-6 text-slate-600">
                      Verified alumni stories and achievements will appear here after the school publishes them.
                    </p>
                  </div>
                </div>
                <button
                  aria-controls="alumni-spotlight-preview"
                  className="mt-5 text-xs font-bold text-slate-500 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                  onClick={() => setShowAlumniPreview(false)}
                  type="button"
                >
                  ← Back to community notice
                </button>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}

function HomeNotices() {
  const [showSampleNotices, setShowSampleNotices] = useState(false)

  return (
    <article className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <div>
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.14em] text-teal-700">
              <BellRing aria-hidden="true" className="size-4" /> Latest notices
            </p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-slate-950">Stay informed</h2>
          </div>
          <Link className="inline-flex min-h-10 shrink-0 items-center gap-1 text-sm font-semibold text-teal-800 hover:text-teal-950" to="/school/notices">
            All notices <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
        {!showSampleNotices ? (
          <div className="mt-6 flex items-center gap-4 rounded-2xl border border-dashed border-slate-200 bg-slate-50/90 p-5">
            <BellRing aria-hidden="true" className="size-11 shrink-0 text-amber-600" />
            <div>
              <p className="text-sm leading-6 text-slate-600">
                No notices published yet. School announcements will appear here when available.
              </p>
              <button
                aria-controls="home-sample-notices"
                aria-expanded={false}
                className="mt-1.5 text-xs font-bold text-teal-800 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                onClick={() => setShowSampleNotices(true)}
                type="button"
              >
                Preview sample school notices
              </button>
            </div>
          </div>
        ) : (
          <div aria-live="polite" className="mt-6 space-y-2.5" id="home-sample-notices">
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium leading-5 text-amber-950">
              Sample preview only — these example notices are not confirmed or published by the school.
            </p>
            <div className="flex items-start justify-between gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3.5">
              <div>
                <span className="mb-1 inline-block rounded-full bg-amber-400/30 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">ADMISSIONS</span>
                <p className="text-xs font-bold text-slate-950">Academic Session 2026–27 Inquiry Desk Open</p>
                <p className="mt-0.5 text-[11px] leading-5 text-slate-600">Parents may submit online admission inquiries for Nursery to Grade 12.</p>
              </div>
              <span className="shrink-0 text-[10px] font-bold text-slate-500">Dec 2026</span>
            </div>
            <div className="flex items-start justify-between gap-3 rounded-2xl border border-sky-200/80 bg-sky-50/70 p-3.5">
              <div>
                <span className="mb-1 inline-block rounded-full bg-sky-400/25 px-2 py-0.5 text-[10px] font-extrabold text-sky-900">CAMPUS</span>
                <p className="text-xs font-bold text-slate-950">Annual Cultural &amp; Sports Celebration Week</p>
                <p className="mt-0.5 text-[11px] leading-5 text-slate-600">Practice schedules and house allocations shared with class mentors.</p>
              </div>
              <span className="shrink-0 text-[10px] font-bold text-slate-500">Upcoming</span>
            </div>
            <button
              aria-controls="home-sample-notices"
              className="text-xs font-bold text-slate-500 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
              onClick={() => setShowSampleNotices(false)}
              type="button"
            >
              ← Back to portal status
            </button>
          </div>
        )}
      </div>
    </article>
  )
}

function HomeEvents() {
  const [showMilestonePreview, setShowMilestonePreview] = useState(false)
  const events = useQuery({
    queryKey: ['public-school', 'events'],
    queryFn: rolePortalApi.publicEvents,
    retry: false,
  })
  const schoolEvents = events.data?.slice(0, 2)

  return (
    <article className="rounded-3xl border border-teal-100 bg-teal-50/60 p-6 shadow-sm sm:p-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.14em] text-teal-800">
            <CalendarDays aria-hidden="true" className="size-4" /> School calendar
          </p>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight text-slate-950">School events</h2>
        </div>
        <Link className="inline-flex min-h-10 shrink-0 items-center gap-1 text-sm font-semibold text-teal-800 hover:text-teal-950" to="/school/events">
          Calendar <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
      <div className="mt-6">
        {events.isPending ? <LoadingState label="Loading upcoming events" /> : null}
        {events.error ? <ErrorState description={toApiError(events.error).message} onRetry={() => void events.refetch()} title="Events unavailable" /> : null}
        {schoolEvents?.length === 0 && !showMilestonePreview ? (
          <div className="rounded-2xl border border-emerald-100 bg-white/80 p-5">
            <p className="text-sm leading-6 text-slate-600">No public events published yet.</p>
            <button
              aria-controls="home-milestone-preview"
              aria-expanded={false}
              className="mt-1.5 text-xs font-bold text-teal-800 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
              onClick={() => setShowMilestonePreview(true)}
              type="button"
            >
              Preview upcoming academic milestones
            </button>
          </div>
        ) : null}
        {schoolEvents?.length === 0 && showMilestonePreview ? (
          <div aria-live="polite" className="space-y-2.5" id="home-milestone-preview">
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium leading-5 text-amber-950">
              Sample calendar preview only — these example activities and dates are not confirmed or published by the school.
            </p>
            <div className="flex items-center gap-3 rounded-2xl border border-emerald-200/80 bg-white p-3">
              <span className="flex size-11 shrink-0 flex-col items-center justify-center rounded-xl bg-emerald-700 text-white">
                <span className="text-[9px] font-bold uppercase">Jan</span>
                <span className="text-sm font-extrabold leading-none">26</span>
              </span>
              <span>
                <strong className="block text-xs text-slate-950">Republic Day Parade &amp; Flag Hoisting</strong>
                <span className="mt-0.5 block text-[11px] leading-5 text-slate-600">RPS School Roh Main Courtyard · 8:30 AM</span>
              </span>
            </div>
            <div className="flex items-center gap-3 rounded-2xl border border-amber-200/80 bg-white p-3">
              <span className="flex size-11 shrink-0 flex-col items-center justify-center rounded-xl bg-amber-400 text-slate-950">
                <span className="text-[9px] font-bold uppercase">Feb</span>
                <span className="text-sm font-extrabold leading-none">14</span>
              </span>
              <span>
                <strong className="block text-xs text-slate-950">Parents Open House &amp; Science Exhibition</strong>
                <span className="mt-0.5 block text-[11px] leading-5 text-slate-600">All Academic Wings · 10:00 AM</span>
              </span>
            </div>
            <button
              aria-controls="home-milestone-preview"
              className="text-xs font-bold text-slate-500 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
              onClick={() => setShowMilestonePreview(false)}
              type="button"
            >
              ← Back to calendar status
            </button>
          </div>
        ) : null}
        <div className="grid gap-3">
          {schoolEvents?.map((event) => (
            <article className="rounded-xl border border-teal-100 bg-white p-4" key={event.id}>
              <p className="text-xs font-semibold text-teal-800">{new Date(event.starts_at).toLocaleString()}</p>
              <h3 className="mt-1 font-semibold text-slate-950">{event.title}</h3>
              <p className="mt-1 line-clamp-2 text-sm leading-6 text-slate-600">{event.description}</p>
            </article>
          ))}
        </div>
      </div>
    </article>
  )
}

function PublicEventsPage() {
  const events = useQuery({
    queryKey: ['public-school', 'events'],
    queryFn: rolePortalApi.publicEvents,
    retry: false,
  })

  return (
    <section aria-labelledby="school-page-title" className="w-full">
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-teal-700">School calendar</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950" id="school-page-title">Events</h1>
      <p className="mt-3 text-sm leading-6 text-slate-600">Public events are posted after school review.</p>
      <div className="mt-6">
        {events.isPending ? <LoadingState label="Loading public events" /> : null}
        {events.error ? <ErrorState description={toApiError(events.error).message} onRetry={() => void events.refetch()} title="Events unavailable" /> : null}
        {events.data?.length === 0 ? <EmptyState title="No public events yet" description="Approved public school events will appear here." /> : null}
        <div className="grid gap-4 md:grid-cols-2">
          {events.data?.map((event) => (
            <article className="rounded-2xl border border-teal-100 bg-white p-6 shadow-lg shadow-slate-900/5" key={event.id}>
              <p className="text-xs font-semibold uppercase tracking-wide text-teal-800">{new Date(event.starts_at).toLocaleString()}</p>
              <h2 className="mt-2 text-xl font-semibold text-slate-950">{event.title}</h2>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{event.description}</p>
              {event.venue ? <p className="mt-3 text-sm font-medium text-slate-700">Venue: {event.venue}</p> : null}
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}

function DemoContactPage() {
  const contactItems = [
    { icon: MapPin, label: 'Visit the school', value: 'Use the Google Maps directions to find the campus.' },
    { icon: Phone, label: 'Call the office', value: '+91 8982559219' },
    { icon: Mail, label: 'Email the office', value: 'anujworld.kumar10@gmail.com' },
    { icon: Clock3, label: 'Office hours', value: 'Monday–Saturday · 8:00 AM–2:00 PM' },
  ]

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(18rem,0.9fr)]">
      <section aria-labelledby="school-page-title" className="rounded-2xl border border-teal-100 bg-white p-6 shadow-lg shadow-slate-900/5 sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-teal-700">Get in touch</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950" id="school-page-title">
          Contact RPS School
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
          For admissions, school information, or general enquiries, contact the school office during business hours.
        </p>
        <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">
          Demo content only — the address, phone number, email, and office hours below are placeholders. Replace them with verified school details before publishing.
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {contactItems.map(({ icon: Icon, label, value }) => (
            <article className="rounded-xl border border-border bg-background p-4" key={label}>
              <span className="flex size-9 items-center justify-center rounded-lg bg-teal-100 text-teal-900">
                <Icon aria-hidden="true" size={18} />
              </span>
              <h2 className="mt-3 text-sm font-semibold text-slate-900">{label}</h2>
              <p className="mt-1 break-words text-sm leading-6 text-slate-600">{value}</p>
            </article>
          ))}
        </div>
      </section>
      <aside className="grid content-start gap-4">
        <section aria-labelledby="location-heading" className="rounded-2xl border border-teal-100 bg-white p-6 shadow-lg shadow-slate-900/5">
          <h2 className="text-lg font-semibold text-slate-950" id="location-heading">Find our campus</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">Open the school location in Google Maps for directions.</p>
          <a
            className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-teal-900 px-4 text-sm font-semibold text-white transition-colors hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            href={schoolMapUrl}
            rel="noopener noreferrer"
            target="_blank"
          >
            <MapPin aria-hidden="true" size={17} /> View location
          </a>
        </section>
        <section className="rounded-2xl bg-slate-900 p-6 text-white shadow-lg shadow-slate-900/10">
          <h2 className="text-lg font-semibold">Admissions enquiry</h2>
          <p className="mt-2 text-sm leading-6 text-slate-300">You can start an admission inquiry online. It does not require a school staff account.</p>
          <Link className="mt-4 inline-flex min-h-10 items-center rounded-lg bg-amber-400 px-4 text-sm font-semibold text-slate-950 hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300" to="/apply">
            Start an inquiry
          </Link>
        </section>
      </aside>
    </div>
  )
}
