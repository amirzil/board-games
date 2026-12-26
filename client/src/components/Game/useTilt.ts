import { useState } from 'react'
import { useMotionValue, useTransform, useMotionTemplate } from 'framer-motion'

interface TiltOptions {
  /** Max rotation in degrees at the card's edge. */
  maxTilt?: number
  /** How far the cardstock edge peeks out at full tilt, in px. */
  edgeReach?: number
}

// Shared mouse-tracked "tabletop card" tilt: rotateX/rotateY follow the
// cursor, a glare sweep tracks the same position, and a thin cardstock-edge
// offset grows with the tilt so lifting a card at an angle reads as a
// physical object with thickness, not a flat sticker.
export function useTilt({ maxTilt = 7, edgeReach = 3 }: TiltOptions = {}) {
  const [hovered, setHovered] = useState(false)
  const mouseX = useMotionValue(0.5)
  const mouseY = useMotionValue(0.5)

  const rotateX = useTransform(mouseY, [0, 1], [maxTilt, -maxTilt])
  const rotateY = useTransform(mouseX, [0, 1], [-maxTilt, maxTilt])
  const glareX = useTransform(mouseX, [0, 1], [0, 100])
  const glareY = useTransform(mouseY, [0, 1], [0, 100])
  const glareBackground = useMotionTemplate`radial-gradient(circle at ${glareX}% ${glareY}%, rgba(255,255,255,0.45), transparent 58%)`
  // The edge "peeks out" on the side the card is tilting away from —
  // opposite sign of the rotation it's paired with.
  const edgeX = useTransform(rotateY, [-maxTilt, maxTilt], [edgeReach, -edgeReach])
  const edgeY = useTransform(rotateX, [-maxTilt, maxTilt], [-edgeReach, edgeReach])

  function onMouseMove(e: React.MouseEvent<HTMLElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    mouseX.set((e.clientX - rect.left) / rect.width)
    mouseY.set((e.clientY - rect.top) / rect.height)
  }
  function onMouseLeave() {
    mouseX.set(0.5)
    mouseY.set(0.5)
    setHovered(false)
  }
  function onMouseEnter() {
    setHovered(true)
  }

  return {
    hovered,
    tiltStyle: { rotateX, rotateY, transformPerspective: 800 },
    edgeStyle: { x: edgeX, y: edgeY },
    glareBackground,
    handlers: { onMouseMove, onMouseEnter, onMouseLeave: onMouseLeave as () => void },
  }
}
