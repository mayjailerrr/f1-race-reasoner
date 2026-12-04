import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'

import { buttonVariants } from '@/shared/components/ui/button'

export function NotFoundPage() {
  return (
    <section className="mx-auto flex min-h-[60vh] w-full max-w-3xl flex-col items-center justify-center gap-5 px-4 py-16 text-center sm:px-6">
      <p className="font-mono text-sm font-medium text-red-700 dark:text-red-400">404</p>
      <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
        This corner of the circuit does not exist.
      </h1>
      <p className="max-w-md text-muted-foreground">
        Check the address or return to the race overview.
      </p>
      <Link to="/" className={buttonVariants()}>
        <ArrowLeft aria-hidden />
        Back to race
      </Link>
    </section>
  )
}
