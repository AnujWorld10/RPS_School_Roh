import type { ReactNode } from 'react'
import {
  BookOpenCheck,
  CalendarDays,
  ClipboardList,
  FileCheck2,
  FileQuestion,
  GraduationCap,
  LayoutDashboard,
  LockKeyhole,
  School,
  Users,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

const pageHeaderIconRules: [RegExp, LucideIcon][] = [
  [/page not found/i, FileQuestion],
  [/restricted|access/i, LockKeyhole],
  [/dashboard/i, LayoutDashboard],
  [/student/i, GraduationCap],
  [/parent|teacher/i, Users],
  [/class|section/i, School],
  [/subject|academic/i, BookOpenCheck],
  [/inquir/i, ClipboardList],
  [/admission|application|document/i, FileCheck2],
  [/interview|event|calendar/i, CalendarDays],
]

type PageHeaderProps = {
  title: string
  description?: string
  actions?: ReactNode
}

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  const Icon = pageHeaderIconRules.find(([pattern]) => pattern.test(title))?.[1] ?? School

  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <span className="mt-0.5 flex size-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-900 ring-1 ring-teal-100">
          <Icon aria-hidden="true" className="size-5" strokeWidth={1.8} />
        </span>
        <div className="min-w-0">
          <h1 className="font-heading text-2xl font-semibold tracking-tight text-slate-950 sm:text-[1.8rem]">
            {title}
          </h1>
          {description ? (
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">{description}</p>
          ) : null}
        </div>
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  )
}
