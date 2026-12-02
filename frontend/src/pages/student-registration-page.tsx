import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, EyeOff, GraduationCap, LoaderCircle } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { z } from 'zod'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { SchoolScene } from '@/components/illustrations/school-scene'
import { PublicSchoolNavigation } from '@/components/layout/public-school-navigation'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  registerStudentPortal,
  verifyStudentPortalRegistration,
  type StudentPortalRegistrationVerification,
} from '@/features/auth/auth-api'
import { toApiError } from '@/lib/api/api-error'

const passwordPolicy =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()\-_=+[\]{}|;:,.<>?]).{8,128}$/

const identitySchema = z.object({
  admission_id: z.string().trim().min(1, 'Enter the admission ID issued by the school.'),
  email: z.string().trim().email('Enter a valid registered email address.'),
  date_of_birth: z
    .string()
    .min(1, 'Enter your date of birth.')
    .refine((value) => z.iso.date().safeParse(value).success, 'Enter a valid date of birth.'),
})

const passwordSchema = z.object({
  password: z.string().regex(
    passwordPolicy,
    'Use at least 8 characters with uppercase, lowercase, a number, and a special character.',
  ),
  confirm_password: z.string().min(1, 'Confirm your password.'),
}).refine((values) => values.password === values.confirm_password, {
  message: 'Passwords do not match.',
  path: ['confirm_password'],
})

type IdentityValues = z.infer<typeof identitySchema>
type PasswordValues = z.infer<typeof passwordSchema>

export function StudentRegistrationPage() {
  const [verificationError, setVerificationError] = useState<string | null>(null)
  const [registrationError, setRegistrationError] = useState<string | null>(null)
  const [studentId, setStudentId] = useState<string | null>(null)
  const [verifiedIdentity, setVerifiedIdentity] = useState<StudentPortalRegistrationVerification | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmation, setShowConfirmation] = useState(false)
  const identityForm = useForm<IdentityValues>({
    resolver: zodResolver(identitySchema),
    defaultValues: { admission_id: '', email: '', date_of_birth: '' },
  })
  const passwordForm = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { password: '', confirm_password: '' },
  })

  const onVerifyIdentity = identityForm.handleSubmit(async (values) => {
    setVerificationError(null)
    try {
      const result = await verifyStudentPortalRegistration(values)
      if (!result.verified) {
        setVerificationError('Admission details could not be verified. Check your details and try again.')
        return
      }
      setVerifiedIdentity(values)
      passwordForm.reset({ password: '', confirm_password: '' })
      setRegistrationError(null)
    } catch (error) {
      setVerificationError(toApiError(error).message)
    }
  })

  const onSetPassword = passwordForm.handleSubmit(async (passwordValues) => {
    if (!verifiedIdentity) {
      setRegistrationError('Verify your admission details before setting a password.')
      return
    }
    setRegistrationError(null)
    try {
      const result = await registerStudentPortal({ ...verifiedIdentity, ...passwordValues })
      setStudentId(result.student_id)
      setVerifiedIdentity(null)
      identityForm.reset({ admission_id: '', email: '', date_of_birth: '' })
    } catch (error) {
      setRegistrationError(toApiError(error).message)
    }
  })

  const handlePasswordDialogOpenChange = (open: boolean) => {
    if (!open) {
      setVerifiedIdentity(null)
      setRegistrationError(null)
      passwordForm.reset({ password: '', confirm_password: '' })
      setShowPassword(false)
      setShowConfirmation(false)
    }
  }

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
      <main className="animate-enter flex min-h-[calc(100vh-3.5rem)] items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">
          <div className="mb-6 flex items-center justify-center gap-3 text-teal-900">
            <span className="flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-md shadow-teal-900/20">
              <GraduationCap aria-hidden="true" size={23} />
            </span>
            <span className="text-lg font-semibold text-slate-950">RPS School Management</span>
          </div>

          <SchoolScene className="school-scene-float mx-auto mb-4 w-44 drop-shadow-sm" />

          <Card>
            <CardHeader>
              <h1 className="font-heading text-xl font-medium leading-snug">
                Create a student account
              </h1>
              <CardDescription>
                Verify your admission ID, registered email, and date of birth. You can set a password only after your school record is confirmed.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {studentId ? (
                <Alert className="border-emerald-200 bg-emerald-50 text-emerald-950" role="status">
                  <AlertTitle>Student account created</AlertTitle>
                  <AlertDescription className="space-y-3 text-emerald-900">
                    <p>
                      Your student ID is <strong className="text-lg">{studentId}</strong>.
                      Keep it safe; you will use it to sign in.
                    </p>
                    <Link
                      className="inline-flex min-h-9 items-center rounded-md bg-teal-900 px-3 py-2 font-semibold text-white hover:bg-teal-800"
                      to="/login"
                    >
                      Continue to sign in
                    </Link>
                  </AlertDescription>
                </Alert>
              ) : (
                <>
                  {verificationError ? (
                    <Alert className="mb-5" variant="destructive" role="alert">
                      <AlertTitle>Admission details could not be verified</AlertTitle>
                      <AlertDescription>{verificationError}</AlertDescription>
                    </Alert>
                  ) : null}
                  <form className="space-y-4" noValidate onSubmit={onVerifyIdentity}>
                    <div className="space-y-1.5">
                      <label className="text-sm font-medium text-slate-800" htmlFor="student-admission-id">
                        Admission ID
                      </label>
                      <Input
                        autoComplete="off"
                        aria-describedby={identityForm.formState.errors.admission_id ? 'student-admission-id-error' : undefined}
                        aria-invalid={Boolean(identityForm.formState.errors.admission_id)}
                        id="student-admission-id"
                        {...identityForm.register('admission_id')}
                      />
                      {identityForm.formState.errors.admission_id ? (
                        <p className="text-sm text-destructive" id="student-admission-id-error">
                          {identityForm.formState.errors.admission_id.message}
                        </p>
                      ) : null}
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-sm font-medium text-slate-800" htmlFor="student-registration-email">
                        Registered Gmail / email address
                      </label>
                      <Input
                        autoComplete="email"
                        aria-describedby={identityForm.formState.errors.email ? 'student-registration-email-error' : undefined}
                        aria-invalid={Boolean(identityForm.formState.errors.email)}
                        id="student-registration-email"
                        inputMode="email"
                        type="email"
                        {...identityForm.register('email')}
                      />
                      {identityForm.formState.errors.email ? (
                        <p className="text-sm text-destructive" id="student-registration-email-error">
                          {identityForm.formState.errors.email.message}
                        </p>
                      ) : null}
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-sm font-medium text-slate-800" htmlFor="student-registration-dob">
                        Date of birth
                      </label>
                      <Input
                        autoComplete="bday"
                        aria-describedby={identityForm.formState.errors.date_of_birth ? 'student-registration-dob-error' : undefined}
                        aria-invalid={Boolean(identityForm.formState.errors.date_of_birth)}
                        id="student-registration-dob"
                        type="date"
                        {...identityForm.register('date_of_birth')}
                      />
                      {identityForm.formState.errors.date_of_birth ? (
                        <p className="text-sm text-destructive" id="student-registration-dob-error">
                          {identityForm.formState.errors.date_of_birth.message}
                        </p>
                      ) : null}
                    </div>

                    <Button className="w-full" disabled={identityForm.formState.isSubmitting} type="submit">
                      {identityForm.formState.isSubmitting ? (
                        <LoaderCircle aria-hidden="true" className="animate-spin" />
                      ) : null}
                      Verify admission details
                    </Button>
                  </form>
                  <p className="mt-5 text-center text-sm text-slate-600">
                    Already registered?{' '}
                    <Link className="font-semibold text-teal-800 underline" to="/login">
                      Sign in
                    </Link>
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
      <Dialog
        onOpenChange={handlePasswordDialogOpenChange}
        open={verifiedIdentity !== null && studentId === null}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Set your student account password</DialogTitle>
            <DialogDescription>
              Your admission details are verified. Choose a password to finish creating your account.
            </DialogDescription>
          </DialogHeader>
          {registrationError ? (
            <Alert variant="destructive" role="alert">
              <AlertTitle>Account setup could not be completed</AlertTitle>
              <AlertDescription>{registrationError}</AlertDescription>
            </Alert>
          ) : null}
          <form className="space-y-4" noValidate onSubmit={onSetPassword}>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-800" htmlFor="student-registration-password">
                Create password
              </label>
              <div className="relative">
                <Input
                  autoComplete="new-password"
                  aria-describedby={passwordForm.formState.errors.password ? 'student-registration-password-error' : undefined}
                  aria-invalid={Boolean(passwordForm.formState.errors.password)}
                  className="pr-10"
                  id="student-registration-password"
                  type={showPassword ? 'text' : 'password'}
                  {...passwordForm.register('password')}
                />
                <Button
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1 top-0"
                  onClick={() => setShowPassword((visible) => !visible)}
                  size="icon-sm"
                  type="button"
                  variant="ghost"
                >
                  {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                </Button>
              </div>
              {passwordForm.formState.errors.password ? (
                <p className="text-sm text-destructive" id="student-registration-password-error">
                  {passwordForm.formState.errors.password.message}
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-800" htmlFor="student-confirm-password">
                Confirm password
              </label>
              <div className="relative">
                <Input
                  autoComplete="new-password"
                  aria-describedby={passwordForm.formState.errors.confirm_password ? 'student-confirm-password-error' : undefined}
                  aria-invalid={Boolean(passwordForm.formState.errors.confirm_password)}
                  className="pr-10"
                  id="student-confirm-password"
                  type={showConfirmation ? 'text' : 'password'}
                  {...passwordForm.register('confirm_password')}
                />
                <Button
                  aria-label={showConfirmation ? 'Hide confirmation password' : 'Show confirmation password'}
                  className="absolute right-1 top-0"
                  onClick={() => setShowConfirmation((visible) => !visible)}
                  size="icon-sm"
                  type="button"
                  variant="ghost"
                >
                  {showConfirmation ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                </Button>
              </div>
              {passwordForm.formState.errors.confirm_password ? (
                <p className="text-sm text-destructive" id="student-confirm-password-error">
                  {passwordForm.formState.errors.confirm_password.message}
                </p>
              ) : null}
            </div>
            <DialogFooter>
              <Button className="w-full" disabled={passwordForm.formState.isSubmitting} type="submit">
                {passwordForm.formState.isSubmitting ? (
                  <LoaderCircle aria-hidden="true" className="animate-spin" />
                ) : null}
                Set password and create account
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
