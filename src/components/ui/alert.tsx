import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const alertVariants = cva(
  "group/alert relative grid w-full gap-0.5 rounded-lg border px-2.5 py-2 text-start text-sm has-data-[slot=alert-action]:relative has-data-[slot=alert-action]:pe-18 has-[>svg]:grid-cols-[auto_1fr] has-[>svg]:gap-x-2 *:[svg]:row-span-2 *:[svg]:translate-y-0.5 *:[svg]:text-current *:[svg:not([class*='size-'])]:size-4",
  {
    variants: {
      actionLayout: {
        default: "",
        inline: [
          "has-data-[slot=alert-action]:pe-2.5 *:data-[slot=alert-action]:static *:data-[slot=alert-action]:col-span-full *:data-[slot=alert-action]:mt-2 *:data-[slot=alert-action]:justify-self-end",
          "@md/main:has-data-[slot=alert-action]:grid-cols-[minmax(0,1fr)_auto] @md/main:has-[>svg]:has-data-[slot=alert-action]:grid-cols-[auto_minmax(0,1fr)_auto]",
          "@md/main:*:data-[slot=alert-action]:col-start-2 @md/main:*:data-[slot=alert-action]:col-end-auto @md/main:has-[>svg]:*:data-[slot=alert-action]:col-start-3",
          "@md/main:*:data-[slot=alert-action]:row-start-1 @md/main:*:data-[slot=alert-action]:row-span-2 @md/main:*:data-[slot=alert-action]:self-center @md/main:*:data-[slot=alert-action]:ms-3 @md/main:*:data-[slot=alert-action]:mt-0",
        ].join(" "),
        "inline-start": [
          "has-data-[slot=alert-action]:pe-2.5 *:data-[slot=alert-action]:static *:data-[slot=alert-action]:col-span-full *:data-[slot=alert-action]:mt-2 *:data-[slot=alert-action]:justify-self-start has-[>svg]:*:data-[slot=alert-action]:col-start-2",
          "@md/main:has-data-[slot=alert-action]:grid-cols-[minmax(0,1fr)_auto] @md/main:has-[>svg]:has-data-[slot=alert-action]:grid-cols-[auto_minmax(0,1fr)_auto]",
          "@md/main:*:data-[slot=alert-action]:col-start-2 @md/main:*:data-[slot=alert-action]:col-end-auto @md/main:has-[>svg]:*:data-[slot=alert-action]:col-start-3",
          "@md/main:*:data-[slot=alert-action]:row-start-1 @md/main:*:data-[slot=alert-action]:row-span-2 @md/main:*:data-[slot=alert-action]:self-center @md/main:*:data-[slot=alert-action]:ms-3 @md/main:*:data-[slot=alert-action]:mt-0",
        ].join(" "),
        flow: "has-data-[slot=alert-action]:pe-2.5 *:data-[slot=alert-action]:static *:data-[slot=alert-action]:col-span-full *:data-[slot=alert-action]:mt-2",
      },
      countdown: {
        true: "isolate overflow-hidden",
        false: "",
      },
      variant: {
        default: "bg-card text-card-foreground",
        destructive:
          "border-destructive/30 bg-destructive/5 text-destructive dark:border-destructive/40 dark:bg-destructive/10 *:data-[slot=alert-description]:text-destructive/90 *:[svg]:text-current",
        warning:
          "border-warning/30 bg-warning/5 text-warning-strong dark:border-warning/40 dark:bg-warning/10 *:data-[slot=alert-description]:text-warning-strong *:[svg]:text-current",
        success:
          "border-success/30 bg-success/5 text-success-strong dark:border-success/40 dark:bg-success/10 *:data-[slot=alert-description]:text-success-strong *:[svg]:text-current",
        offline:
          "border-offline-foreground/40 bg-offline text-offline-foreground *:data-[slot=alert-description]:text-offline-foreground *:[svg]:text-current",
        info:
          "border-info/30 bg-info/5 text-primary dark:border-info/40 dark:bg-info/10 dark:text-info *:data-[slot=alert-description]:text-primary dark:*:data-[slot=alert-description]:text-info *:[svg]:text-current",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Alert({
  className,
  variant,
  countdown,
  actionLayout,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return (
    <div
      data-slot="alert"
      role="alert"
      data-countdown={countdown || undefined}
      className={cn(alertVariants({ variant, countdown, actionLayout }), className)}
      {...props}
    />
  )
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn(
        "font-medium group-has-[>svg]/alert:col-start-2 [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground",
        className
      )}
      {...props}
    />
  )
}

function AlertDescription({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        "text-sm text-balance text-muted-foreground md:text-pretty [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground [&_p:not(:last-child)]:mb-4",
        className
      )}
      {...props}
    />
  )
}

function AlertAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-action"
      className={cn("absolute top-2 end-2", className)}
      {...props}
    />
  )
}

export { Alert, AlertTitle, AlertDescription, AlertAction }
