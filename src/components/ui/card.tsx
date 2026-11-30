import * as React from "react"
import { cn } from "cn"

function Card({
  className,
  size = "default",
  height = "default",
  ...props
}: React.ComponentProps<"div"> & {
  size?: "default" | "sm"
  /** `fill` lets the card shrink to its parent's height, for a `scroll` content. */
  height?: "default" | "fill"
}) {
  return (
    <div
      data-slot="card"
      data-size={size}
      className={cn(
        "group/card flex flex-col gap-(--card-spacing) overflow-hidden rounded-xl bg-card py-(--card-spacing) text-sm text-card-foreground ring-1 ring-foreground/10 [--card-spacing:--spacing(4)] has-data-[slot=card-footer]:pb-0 has-[>img:first-child]:pt-0 data-[size=sm]:[--card-spacing:--spacing(3)] data-[size=sm]:has-data-[slot=card-footer]:pb-0 *:[img:first-child]:rounded-t-xl *:[img:last-child]:rounded-b-xl",
        height === "fill" && "min-h-0",
        className
      )}
      {...props}
    />
  )
}

function CardHeader({
  className,
  spacing = "default",
  align = "default",
  ...props
}: React.ComponentProps<"div"> & {
  spacing?: "default" | "tight"
  align?: "default" | "center"
}) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        "group/card-header @container/card-header grid auto-rows-min items-start gap-1 rounded-t-xl px-(--card-spacing) has-data-[slot=card-action]:grid-cols-[1fr_auto] has-data-[slot=card-description]:grid-rows-[auto_auto] [.border-b]:pb-(--card-spacing)",
        spacing === "tight" && "pb-2",
        align === "center" && "justify-items-center text-center",
        className
      )}
      {...props}
    />
  )
}

function CardTitle({
  className,
  size = "default",
  ...props
}: React.ComponentProps<"div"> & { size?: "default" | "lg" }) {
  return (
    <div
      data-slot="card-title"
      className={cn(
        "font-heading text-base leading-snug font-medium group-data-[size=sm]/card:text-sm",
        size === "lg" && "text-xl font-bold tracking-tight",
        className
      )}
      {...props}
    />
  )
}

function CardDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-action"
      className={cn(
        "col-start-2 row-span-2 row-start-1 self-start justify-self-end",
        className
      )}
      {...props}
    />
  )
}

function CardContent({
  className,
  scroll = false,
  ...props
}: React.ComponentProps<"div"> & { scroll?: boolean }) {
  return (
    <div
      data-slot="card-content"
      className={cn(
        "px-(--card-spacing)",
        scroll && "min-h-0 overflow-y-auto",
        className
      )}
      {...props}
    />
  )
}

function CardFooter({
  className,
  align = "default",
  ...props
}: React.ComponentProps<"div"> & { align?: "default" | "center" }) {
  return (
    <div
      data-slot="card-footer"
      className={cn(
        "flex items-center rounded-b-xl border-t bg-muted/50 p-(--card-spacing)",
        align === "center" && "justify-center",
        className
      )}
      {...props}
    />
  )
}

export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
}
