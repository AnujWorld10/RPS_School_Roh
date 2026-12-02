import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, EyeOff, GraduationCap, LoaderCircle, LockKeyhole } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { SchoolScene } from '@/components/illustrations/school-scene'
import { PublicSchoolNavigation } from '@/components/layout/public-school-navigation'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { toApiError } from '@/lib/api/api-error'
import { useAuth } from '@/features/auth/auth-context'
import { roleLandingPath } from '@/features/auth/permissions'

type LoginFormValues = {
  identifier: string
  password: string
}

type LoginLocationState = {
  from?: { pathname?: string }
  sessionExpired?: boolean
  logoutError?: string
}

function safeReturnPath(pathname: string | undefined) {
  return pathname?.startsWith('/') && !pathname.startsWith('//') && pathname !== '/login'
    ? pathname
    : '/dashboard'
}

export function LoginPage() {
  const auth = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [apiError, setApiError] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const routeState = location.state as LoginLocationState | null
  const loginSchema = z.object({
    identifier: z.string().trim().min(1, 'Enter your email address or student ID.'),
    password: z.string().min(1, 'Password is required.'),
  })
  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: '', password: '' },
  })

  const onSubmit = form.handleSubmit(async (credentials) => {
    setApiError(null)
    try {
      const user = await auth.login({
        identifier: credentials.identifier.trim(),
        password: credentials.password,
      })
      navigate(
        routeState?.from?.pathname
          ? safeReturnPath(routeState.from.pathname)
          : roleLandingPath(user.roles),
        { replace: true },
      )
    } catch (error) {
      setApiError(toApiError(error).message)
    }
  })

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-white/95 shadow-sm shadow-slate-900/5">
        <div className="mx-auto max-w-6xl px-4 py-3 sm:px-6">
          <div className="mb-2 flex justify-end">
            <Link
              className="rounded-md bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
              to="/apply"
            >
              Open the public admission portal
            </Link>
          </div>
          <PublicSchoolNavigation />
        </div>
      </header>
      <main className="animate-enter mx-auto grid min-h-[calc(100vh-8rem)] w-full max-w-7xl items-center gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(24rem,0.9fr)] lg:gap-12 lg:px-8 lg:py-12">
        <section className="relative hidden min-h-[610px] flex-col justify-between overflow-hidden rounded-[2rem] bg-[linear-gradient(145deg,#102945_0%,#145365_100%)] p-9 text-white shadow-2xl shadow-slate-950/15 lg:flex xl:p-12">
          <div aria-hidden="true" className="absolute -right-24 -top-28 size-80 rounded-full border border-white/10" />
          <div aria-hidden="true" className="absolute -right-8 -top-12 size-56 rounded-full border border-white/10" />
          <div className="relative z-10 max-w-xl">
            <div className="mb-10 flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-amber-300 text-slate-950 shadow-lg shadow-black/15">
                <GraduationCap aria-hidden="true" size={24} />
              </span>
              <span>
                <span className="block text-sm font-bold tracking-wide">RPS SCHOOL ROH</span>
                <span className="mt-0.5 block text-xs text-teal-100/80">School management</span>
              </span>
            </div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-200">A place to learn and grow</p>
            <h2 className="mt-4 font-heading text-3xl font-semibold leading-tight tracking-tight xl:text-4xl">
              One school community, connected.
            </h2>
            <p className="mt-4 max-w-lg text-sm leading-6 text-slate-200">
              Secure access for students, families, teachers, staff, and school administrators.
            </p>
          </div>
          <SchoolScene className="school-scene-float relative z-10 mx-auto -my-3 w-full max-w-[440px] drop-shadow-2xl" />
          <p className="relative z-10 text-xs text-slate-300">Sign in to continue to your school portal.</p>
        </section>

        <div className="mx-auto w-full max-w-xl">
          <div className="mb-6 flex items-center justify-center gap-3 lg:hidden">
            <span className="flex size-11 items-center justify-center rounded-2xl bg-amber-300 text-slate-950 shadow-md shadow-amber-900/15">
              <GraduationCap aria-hidden="true" size={23} />
            </span>
            <span className="text-lg font-semibold text-slate-950">RPS School Management</span>
          </div>

          <Card className="border-white/80 bg-white shadow-xl shadow-slate-950/10">
          <CardHeader className="pb-4">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-teal-700">RPS School Roh</p>
            <h1 className="font-heading text-2xl font-semibold leading-snug tracking-tight">Sign in</h1>
              <CardDescription>
              Sign in with your registered email address or school-issued student ID and password.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {routeState?.sessionExpired ? (
              <Alert className="mb-5">
                <LockKeyhole aria-hidden="true" />
                <AlertTitle>Session ended</AlertTitle>
                <AlertDescription>
                  Your session could not be renewed. Sign in again to continue.
                </AlertDescription>
              </Alert>
            ) : null}
            {routeState?.logoutError ? (
              <Alert className="mb-5" variant="destructive">
                <AlertTitle>Signed out locally</AlertTitle>
                <AlertDescription>{routeState.logoutError}</AlertDescription>
              </Alert>
            ) : null}
            {apiError ? (
              <Alert className="mb-5" variant="destructive" role="alert">
                <AlertTitle>Sign-in failed</AlertTitle>
                <AlertDescription>{apiError}</AlertDescription>
              </Alert>
            ) : null}

            <form className="space-y-4" noValidate onSubmit={onSubmit}>
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-800" htmlFor="login-identifier">
                  Email or student ID
                </label>
                <Input
                  autoComplete="username"
                  aria-describedby={form.formState.errors.identifier ? 'login-identifier-error' : undefined}
                  aria-invalid={Boolean(form.formState.errors.identifier)}
                  id="login-identifier"
                  placeholder="Email address or RPS00001"
                  type="text"
                  {...form.register('identifier')}
                />
                {form.formState.errors.identifier ? (
                  <p className="text-sm text-destructive" id="login-identifier-error">
                    {form.formState.errors.identifier.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-800" htmlFor="login-password">
                  Password
                </label>
                <div className="relative">
                  <Input
                    autoComplete="current-password"
                    aria-describedby={
                      form.formState.errors.password ? 'login-password-error' : undefined
                    }
                    aria-invalid={Boolean(form.formState.errors.password)}
                    className="pr-10"
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    {...form.register('password')}
                  />
                  <Button
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-0"
                    onClick={() => setShowPassword((visible) => !visible)}
                    size="icon-sm"
                    type="button"
                    variant="ghost"
                  >
                    {showPassword
                      ? <EyeOff aria-hidden="true" />
                      : <Eye aria-hidden="true" />}
                  </Button>
                </div>
                {form.formState.errors.password ? (
                  <p className="text-sm text-destructive" id="login-password-error">
                    {form.formState.errors.password.message}
                  </p>
                ) : null}
              </div>

              <Button
                className="w-full"
                disabled={form.formState.isSubmitting || auth.isLoggingIn}
                type="submit"
              >
                {form.formState.isSubmitting || auth.isLoggingIn ? (
                  <LoaderCircle aria-hidden="true" className="animate-spin" />
                ) : null}
                Sign in
              </Button>
            </form>
            <p className="mt-5 text-center text-sm text-slate-600">
              New student?{' '}
              <Link className="font-semibold text-teal-800 underline" to="/student/register">
                Sign up with your admission details
              </Link>
            </p>
          </CardContent>
          </Card>
        </div>
      </main>
    </div>
  )
}
