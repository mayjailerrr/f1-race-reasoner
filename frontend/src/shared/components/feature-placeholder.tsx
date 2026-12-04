import type { LucideIcon } from 'lucide-react'

type FeaturePlaceholderProps = {
  icon: LucideIcon
  path: string
  title: string
  description: string
}

export function FeaturePlaceholder({
  icon: Icon,
  path,
  title,
  description,
}: FeaturePlaceholderProps) {
  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-12 sm:px-6 sm:py-16">
      <div className="flex max-w-3xl flex-col gap-5 border-l-2 border-red-600 pl-5 sm:pl-7">
        <div className="flex items-center gap-2 text-sm font-medium text-red-700 dark:text-red-400">
          <Icon className="size-4" aria-hidden />
          <code className="font-mono">{path}</code>
        </div>
        <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">{title}</h1>
        <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground">{description}</p>
      </div>

      <div className="grid gap-3 border-y py-8 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div>
          <h2 className="text-base font-medium">This screen is being wired next.</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            The route, navigation, and layout are in place. Feature content will land here without
            changing the app shell.
          </p>
        </div>
        <p className="font-mono text-xs text-muted-foreground">route: {path}</p>
      </div>
    </section>
  )
}
