import logo from '../assets/pistontv-logo-colour.svg'

// pistonTV's full-colour logo (Henry's pistonTV.svg: white letters over the gradient stripes), still.
// Used at the foot of Settings, in the screensaver's corner and as a clock-corner widget.

export function PistonLogo({ className }: { className?: string }) {
  return <img className={`piston-logo ${className ?? ''}`} src={logo} alt="pistonTV" draggable={false} />
}
