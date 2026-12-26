import { motion } from 'framer-motion'
import type { Noble, NonGoldColor } from '@splendor/shared'
import NobleMedallion from './NobleMedallion'
import { useTilt } from './useTilt'
import styles from './NobleCard.module.css'

interface NobleCardProps {
  noble: Noble
  isAttainable?: boolean
}

export default function NobleCard({ noble, isAttainable }: NobleCardProps) {
  const reqEntries = Object.entries(noble.requirement).filter(([, v]) => (v ?? 0) > 0) as [NonGoldColor, number][]
  const { hovered, tiltStyle, edgeStyle, glareBackground, handlers } = useTilt({ maxTilt: 5, edgeReach: 2 })

  return (
    <motion.div
      className={`${styles.card} ${isAttainable ? styles.attainable : ''}`}
      {...handlers}
      style={tiltStyle}
      whileHover={{ y: -3 }}
    >
      <motion.div className={styles.edge} style={edgeStyle} />
      <div className={styles.portrait}>
        <NobleMedallion />
      </div>
      <div className={styles.points}>{noble.points}</div>
      <div className={styles.requirements}>
        {reqEntries.map(([color, amount]) => (
          <div key={color} className={`${styles.req} ${styles[`req_${color}`]}`}>
            <span className={styles.reqAmount}>{amount}</span>
          </div>
        ))}
      </div>
      <motion.div
        className={styles.glare}
        style={{ background: glareBackground }}
        animate={{ opacity: hovered ? 1 : 0 }}
        transition={{ duration: 0.15 }}
      />
    </motion.div>
  )
}
