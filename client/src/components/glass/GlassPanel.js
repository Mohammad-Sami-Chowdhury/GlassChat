"use client";

export function GlassPanel({
  as: Component = "div",
  variant = "card",
  preset = "standard",
  interactive = false,
  className = "",
  children,
  ...props
}) {
  return (
    <Component
      className={"lg-glass-surface lg-panel--" + variant + " " + className}
      data-lg-preset={preset}
      data-lg-interactive={interactive ? "true" : "false"}
      {...props}
    >
      {children}
    </Component>
  );
}
