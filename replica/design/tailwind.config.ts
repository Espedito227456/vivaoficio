const tailwindConfig = {
  theme: {
    extend: {
      colors: {
        bg: "var(--color-bg)",
        surface: "var(--color-surface)",
        "surface-raised": "var(--color-surface-raised)",
        "surface-muted": "var(--color-surface-muted)",
        "success-surface": "var(--color-success-surface)",
        "warning-surface": "var(--color-warning-surface)",
        "danger-surface": "var(--color-danger-surface)",
        "info-surface": "var(--color-info-surface)",
        border: "var(--color-border)",
        "border-input": "var(--color-border-input)",
        text: "var(--color-text)",
        muted: "var(--color-text-muted)",
        accent: "var(--color-accent)",
        "accent-hover": "var(--color-accent-hover)",
        "accent-soft": "var(--color-accent-soft)",
        "secondary-soft": "var(--color-secondary-soft)",
        "on-accent": "var(--color-on-accent)",
        secondary: "var(--color-secondary)",
        "on-secondary": "var(--color-on-secondary)",
        danger: "var(--color-danger)",
        "on-danger": "var(--color-on-danger)",
        success: "var(--color-success)",
        "on-success": "var(--color-on-success)",
        warning: "var(--color-warning)",
        "on-warning": "var(--color-on-warning)",
        info: "var(--color-info)",
        "on-info": "var(--color-on-info)",
        focus: "var(--color-focus)",
        sun: "var(--color-sun)",
        "on-sun": "var(--color-on-sun)",
        "coral-text": "var(--color-coral-text)",
        "nav-bg": "var(--color-nav-bg)",
        "nav-text": "var(--color-nav-text)",
        "nav-active": "var(--color-nav-active)"
      },
      fontFamily: {
        sans: ["var(--font-sans)"],
        display: ["var(--font-display)"],
        mono: ["var(--font-mono)"]
      },
      fontSize: {
        xs: ["var(--text-xs)", { lineHeight: "var(--text-xs-line)" }],
        sm: ["var(--text-sm)", { lineHeight: "var(--text-sm-line)" }],
        base: ["var(--text-base)", { lineHeight: "var(--text-base-line)" }],
        lg: ["var(--text-lg)", { lineHeight: "var(--text-lg-line)" }],
        xl: ["var(--text-xl)", { lineHeight: "var(--text-xl-line)" }],
        display: ["var(--text-display)", { lineHeight: "var(--text-display-line)" }]
      },
      fontWeight: {
        regular: "400",
        medium: "500",
        semibold: "600",
        bold: "700"
      },
      screens: {
        sm: "640px",
        md: "768px",
        lg: "1024px",
        xl: "1280px"
      },
      spacing: {
        0: "var(--space-0)",
        1: "var(--space-1)",
        2: "var(--space-2)",
        3: "var(--space-3)",
        4: "var(--space-4)",
        6: "var(--space-6)",
        8: "var(--space-8)",
        12: "var(--space-12)",
        16: "var(--space-16)"
      },
      borderRadius: {
        sm: "var(--radius-sm)",
        md: "var(--radius-md)",
        lg: "var(--radius-lg)",
        xl: "var(--radius-xl)",
        full: "var(--radius-pill)"
      },
      boxShadow: {
        card: "var(--shadow-card)",
        pop: "var(--shadow-pop)",
        focus: "var(--shadow-focus)"
      },
      transitionDuration: {
        fast: "var(--motion-fast)",
        base: "var(--motion-base)",
        slow: "var(--motion-slow)"
      },
      maxWidth: {
        content: "var(--content-max)"
      }
    }
  }
};

export default tailwindConfig;
