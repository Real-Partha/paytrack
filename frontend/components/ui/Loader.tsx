import { motion } from "framer-motion";

/**
 * sizes:
 *  "xs"  — 14px, just the orbit ring — for inside buttons
 *  "sm"  — 28px, face + ring — for modals / inline sections
 *  "md"  — 36px (default) — for full-page / section loading states
 *  "lg"  — 48px — for hero loading states
 */
export default function Loader({ size = "md" }: { size?: "xs" | "sm" | "md" | "lg" }) {
  if (size === "xs") {
    return (
      <div className="relative flex-shrink-0" style={{ width: 14, height: 14 }}>
        <motion.div
          className="absolute inset-0 rounded-full"
          style={{
            border: "2px solid transparent",
            borderTopColor: "#7c3aed",
            borderRightColor: "rgba(236,72,153,0.45)",
          }}
          animate={{ rotate: 360 }}
          transition={{ duration: 0.75, repeat: Infinity, ease: "linear" }}
        />
        <motion.div
          className="absolute inset-[3px] rounded-full"
          style={{
            border: "1.5px solid transparent",
            borderBottomColor: "rgba(6,182,212,0.6)",
          }}
          animate={{ rotate: -360 }}
          transition={{ duration: 1.1, repeat: Infinity, ease: "linear" }}
        />
      </div>
    );
  }

  const dim = size === "lg" ? 48 : size === "sm" ? 28 : 36;
  const faceInset = Math.round(dim * 0.2);
  const eyeW = Math.max(3, Math.round(dim * 0.115));
  const eyeH = Math.max(3, Math.round(dim * 0.13));
  const dotSize = Math.max(2, Math.round(dim * 0.09));

  return (
    <div className="relative flex-shrink-0" style={{ width: dim, height: dim }}>
      {/* Ambient glow */}
      <motion.div
        className="absolute inset-0 rounded-full"
        style={{ background: "radial-gradient(circle, rgba(124,58,237,0.25) 0%, transparent 70%)" }}
        animate={{ scale: [0.9, 1.15, 0.9], opacity: [0.4, 0.8, 0.4] }}
        transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
      />

      {/* Outer orbit ring + trailing dot */}
      <motion.div
        className="absolute inset-0 rounded-full"
        style={{
          border: "2px solid transparent",
          borderTopColor: "#7c3aed",
          borderRightColor: "rgba(236,72,153,0.4)",
        }}
        animate={{ rotate: 360 }}
        transition={{ duration: 1.1, repeat: Infinity, ease: "linear" }}
      >
        <div
          className="absolute rounded-full bg-purple-400"
          style={{
            width: dotSize,
            height: dotSize,
            top: -(dotSize / 2),
            left: "50%",
            marginLeft: -(dotSize / 2),
            boxShadow: "0 0 6px 1px rgba(124,58,237,0.9)",
          }}
        />
      </motion.div>

      {/* Inner counter-rotating ring + cyan dot */}
      <motion.div
        className="absolute rounded-full"
        style={{
          inset: Math.round(dim * 0.1),
          border: "1.5px solid transparent",
          borderBottomColor: "rgba(6,182,212,0.65)",
          borderLeftColor: "rgba(124,58,237,0.3)",
        }}
        animate={{ rotate: -360 }}
        transition={{ duration: 1.7, repeat: Infinity, ease: "linear" }}
      >
        <div
          className="absolute rounded-full bg-cyan-400"
          style={{
            width: dotSize - 1,
            height: dotSize - 1,
            bottom: -((dotSize - 1) / 2),
            left: "50%",
            marginLeft: -((dotSize - 1) / 2),
            boxShadow: "0 0 5px 1px rgba(6,182,212,0.8)",
          }}
        />
      </motion.div>

      {/* Mini robot face */}
      <div
        className="absolute flex items-center justify-around bg-[#0d0d1a] border border-purple-500/40 rounded-[6px]"
        style={{ inset: faceInset, padding: `0 ${Math.round(eyeW * 0.5)}px` }}
      >
        {/* Left eye */}
        <motion.div
          className="rounded-full bg-purple-500"
          style={{ width: eyeW, height: eyeH, boxShadow: "0 0 4px rgba(124,58,237,0.8)" }}
          animate={{ scaleY: [1, 1, 0.08, 1, 1] }}
          transition={{ duration: 3.2, repeat: Infinity, repeatDelay: 0.4, ease: "easeInOut" }}
        />
        {/* Right eye */}
        <motion.div
          className="rounded-full bg-purple-500"
          style={{ width: eyeW, height: eyeH, boxShadow: "0 0 4px rgba(124,58,237,0.8)" }}
          animate={{ scaleY: [1, 1, 0.08, 1, 1] }}
          transition={{ duration: 3.2, repeat: Infinity, repeatDelay: 0.55, ease: "easeInOut" }}
        />
      </div>
    </div>
  );
}
