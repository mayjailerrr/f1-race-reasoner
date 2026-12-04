import { Code2, Flag, Trophy } from 'lucide-react'
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { toast } from 'sonner'

import { useHealth } from '@/shared/api/health'
import { Button, buttonVariants } from '@/shared/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/components/ui/card'
import { Skeleton } from '@/shared/components/ui/skeleton'

function HomePage() {
  const health = useHealth()

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 py-16">
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <Flag className="size-4" />
          Formula 1 reasoning engine
        </div>
        <h1 className="max-w-2xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
          Explore race decisions with explainable Prolog proofs.
        </h1>
        <p className="max-w-2xl text-lg text-muted-foreground">
          This is the frontend foundation for the F1 Race Reasoner API. The domain adapter is ready;
          feature screens land in the next issues.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Trophy className="size-5" />
              Typed API client
            </CardTitle>
            <CardDescription>
              Vite proxies <code className="font-mono">/api</code> to the SWI-Prolog adapter on port
              8080.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => toast.info('Feature work starts here.')}>Test a toast</Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Code2 className="size-5" />
              Shared UI kit
            </CardTitle>
            <CardDescription>
              shadcn/ui primitives live in{' '}
              <code className="font-mono">src/shared/components/ui</code>.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link to="/missing" className={buttonVariants({ variant: 'outline' })}>
              Try router fallback
            </Link>
          </CardContent>
        </Card>

        <Card className="sm:col-span-2">
          <CardHeader>
            <CardTitle>Backend health</CardTitle>
            <CardDescription>
              Live response from <code className="font-mono">GET /api/v1/health</code>.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {health.isPending ? (
              <Skeleton className="h-9 w-40" />
            ) : health.isError ? (
              <p className="text-sm text-destructive">{health.error.message}</p>
            ) : (
              <pre className="rounded-md bg-muted p-3 font-mono text-sm">
                {JSON.stringify(health.data)}
              </pre>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function NotFoundPage() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-sm font-medium text-muted-foreground">404</p>
      <h1 className="text-3xl font-semibold tracking-tight">Page not found</h1>
      <Link to="/" className={buttonVariants()}>
        Back to the pit lane
      </Link>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-background">
        <header className="border-b">
          <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-6">
            <Link to="/" className="flex items-center gap-2 font-semibold">
              <Flag className="size-5" />
              F1 Race Reasoner
            </Link>
            <span className="text-sm text-muted-foreground">v0.1 scaffold</span>
          </div>
        </header>

        <main>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  )
}
