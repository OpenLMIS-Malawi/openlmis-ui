import * as React from "react"
import { usePageGatedOpen, useRetainedPortal } from "@/components/shared/page-visibility"
import { useTopmostModal } from "@/components/shared/topmost-modal"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { XIcon } from "lucide-react"

const DialogCloseLabelContext = React.createContext("Close")

function DialogCloseLabelProvider({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return <DialogCloseLabelContext value={label}>{children}</DialogCloseLabelContext>
}

const DialogOpenContext = React.createContext(false)

function Dialog({
  open,
  defaultOpen,
  onOpenChange,
  onOpenChangeComplete,
  ...props
}: DialogPrimitive.Root.Props) {
  const gated = usePageGatedOpen({ open, defaultOpen, onOpenChange, closeOnHide: false })
  const { hidden } = gated
  return (
    <DialogOpenContext value={gated.currentOpen}>
      <DialogPrimitive.Root
        data-slot="dialog"
        {...props}
        open={gated.open}
        onOpenChange={gated.onOpenChange}
        onOpenChangeComplete={(next) => {
          if (!hidden) onOpenChangeComplete?.(next)
        }}
      />
    </DialogOpenContext>
  )
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  const { hidden, keepMounted } = useRetainedPortal(React.use(DialogOpenContext))
  return (
    <DialogPrimitive.Portal
      data-slot="dialog-portal"
      container={typeof document === "undefined" ? undefined : document.body}
      {...props}
      keepMounted={keepMounted || props.keepMounted}
      hidden={hidden || props.hidden}
      inert={hidden || props.inert}
    />
  )
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 isolate z-50 bg-black/10 duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className
      )}
      {...props}
    />
  )
}

const dialogContentVariants = cva(
  "fixed top-1/2 start-1/2 z-50 w-full max-w-[calc(100%-2rem)] -translate-x-1/2 rtl:translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl bg-popover p-4 text-sm text-popover-foreground ring-1 ring-foreground/10 duration-100 transition-[scale,opacity,filter] motion-reduce:transition-none data-nested-dialog-open:pointer-events-none data-nested-dialog-open:scale-95 data-nested-dialog-open:opacity-75 data-nested-dialog-open:blur-xs aria-hidden:pointer-events-none aria-hidden:scale-95 aria-hidden:opacity-75 aria-hidden:blur-xs in-aria-hidden:pointer-events-none in-aria-hidden:scale-95 in-aria-hidden:opacity-75 in-aria-hidden:blur-xs outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
  {
    variants: {
      size: {
        default: "sm:max-w-sm",
        lg: "sm:max-w-lg",
        xl: "sm:max-w-3xl",
        "2xl": "sm:max-w-5xl",
        table: "sm:max-w-xl",
      },
      height: {
        auto: "",
        fixed: "h-[min(52rem,calc(100dvh-2rem))]",
      },
      // `scroll` keeps the dialog inside the viewport; its child decides what scrolls.
      layout: {
        default: "grid",
        scroll: "flex max-h-[calc(100dvh-2rem)] flex-col",
      },
    },
    defaultVariants: {
      size: "default",
      height: "auto",
      layout: "default",
    },
  }
)

function DialogContent({
  className,
  children,
  showCloseButton = true,
  size,
  height,
  layout,
  ...props
}: DialogPrimitive.Popup.Props &
  VariantProps<typeof dialogContentVariants> & {
    showCloseButton?: boolean
  }) {
  const closeLabel = React.use(DialogCloseLabelContext)
  const topmost = useTopmostModal<HTMLDivElement>(React.use(DialogOpenContext))
  return (
    <DialogPortal>
      <DialogOverlay ref={topmost} />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(dialogContentVariants({ size, height, layout }), className)}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            render={
              <Button
                variant="ghost"
                className="absolute top-2 end-2"
                size="icon-sm"
              />
            }
          >
            <XIcon
            />
            <span className="sr-only">{closeLabel}</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  )
}

function DialogHeader({
  className,
  spacing = "default",
  ...props
}: React.ComponentProps<"div"> & { spacing?: "default" | "tight" }) {
  return (
    <div
      data-slot="dialog-header"
      className={cn(
        "flex flex-col",
        spacing === "tight" ? "gap-1" : "gap-2",
        className
      )}
      {...props}
    />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  wrap = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
  wrap?: boolean
}) {
  const closeLabel = React.use(DialogCloseLabelContext)
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "-mx-4 -mb-4 flex flex-col-reverse gap-2 rounded-b-xl border-t bg-muted/50 p-4 sm:flex-row sm:justify-end",
        wrap && "sm:flex-wrap",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close render={<Button variant="outline" />}>
          {closeLabel}
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({
  className,
  size = "default",
  ...props
}: DialogPrimitive.Title.Props & { size?: "default" | "lg" }) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        "font-heading leading-none",
        size === "lg" ? "text-lg/none font-semibold" : "text-base font-medium",
        className
      )}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "text-sm text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground",
        className
      )}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogCloseLabelProvider,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
