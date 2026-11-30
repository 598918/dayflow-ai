interface LogoProps {
  compact?: boolean
}

export function Logo({ compact = false }: LogoProps) {
  return (
    <div className="product-logo" aria-label="DayFlow AI">
      <span className="logo-mark" aria-hidden="true"><i /><i /><i /><i /></span>
      {!compact && <span>DayFlow <strong>AI</strong></span>}
    </div>
  )
}
