// The opening animation: the logo assembles, then the four-step journey lights up.
// Plays once per browser session, can be skipped by clicking or pressing a key, and can be replayed.
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { Emblem, JOURNEY, JourneyIcon, Sky, SUBLINE, TAGLINE, Wordmark } from "./Brand";

const SEEN = "zerova.intro";
export const REPLAY_EVENT = "zerova:replay-intro";
const LENGTH_MS = 5600;

function alreadySeen(): boolean {
  try {
    return sessionStorage.getItem(SEEN) === "1";
  } catch {
    return false;
  }
}

export default function IntroSplash() {
  const reduced = useReducedMotion();
  const [run, setRun] = useState(() => (alreadySeen() ? 0 : 1)); // 0 = hidden; a new number replays it

  useEffect(() => {
    const replay = () => setRun((n) => n + 1 || 1);
    window.addEventListener(REPLAY_EVENT, replay);
    return () => window.removeEventListener(REPLAY_EVENT, replay);
  }, []);

  useEffect(() => {
    if (!run) return;
    const finish = () => {
      try {
        sessionStorage.setItem(SEEN, "1");
      } catch {
        /* it will simply play again next time */
      }
      setRun(0);
    };
    const timer = window.setTimeout(finish, reduced ? 900 : LENGTH_MS);
    // a short pause first, so the click that asked for a replay does not skip it
    const listen = window.setTimeout(() => {
      window.addEventListener("keydown", finish, { once: true });
      window.addEventListener("pointerdown", finish, { once: true });
    }, 300);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(listen);
      window.removeEventListener("keydown", finish);
      window.removeEventListener("pointerdown", finish);
    };
  }, [run, reduced]);

  const at = (delay: number) => (reduced ? 0 : delay);

  return (
    <AnimatePresence>
      {run > 0 && (
        <motion.div
          key={run}
          className="zv-night fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden px-6"
          exit={{ opacity: 0, scale: 1.06, filter: "blur(10px)" }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          role="status"
          aria-label="Zerova is opening"
        >
          <Sky />
          <motion.img
            src="/brand/horizon.webp"
            alt=""
            className="zv-horizon"
            initial={{ y: 120, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: at(0.4), duration: 1.8, ease: "easeOut" }}
          />
          <div className="relative z-10 -mt-[8vh] flex flex-col items-center gap-2 md:flex-row md:gap-8">
            <motion.div
              initial={{ scale: 0.2, rotate: -35, opacity: 0, filter: "blur(18px)" }}
              animate={{ scale: 1, rotate: 0, opacity: 1, filter: "blur(0px)" }}
              transition={{ duration: at(1.25), ease: [0.16, 1, 0.3, 1] }}
            >
              <Emblem orbit className="w-44 sm:w-56 md:w-72" />
            </motion.div>
            <div className="flex flex-col items-center">
              <motion.div
                initial={{ clipPath: "inset(0 100% 0 0)", x: -30 }}
                animate={{ clipPath: "inset(0 0% 0 0)", x: 0 }}
                transition={{ delay: at(0.95), duration: at(1.05), ease: [0.65, 0, 0.35, 1] }}
              >
                <Wordmark className="w-64 sm:w-80 md:w-[27rem]" />
              </motion.div>
              <p className="mt-3 text-center text-sm font-medium sm:text-lg" aria-label={TAGLINE}>
                {TAGLINE.split(" ").map((word, i) => (
                  <motion.span
                    key={`${word}-${i}`}
                    className={`inline-block ${i === 0 || i > 3 ? "text-lime-300" : "text-white"}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: at(1.8 + i * 0.09) }}
                  >
                    {word}&nbsp;
                  </motion.span>
                ))}
              </p>
              <motion.p
                className="mt-2 text-center text-[10px] uppercase tracking-[0.42em] text-emerald-100/70 sm:text-xs"
                initial={{ opacity: 0, letterSpacing: "0.9em" }}
                animate={{ opacity: 1, letterSpacing: "0.42em" }}
                transition={{ delay: at(2.4), duration: at(0.9) }}
              >
                {SUBLINE}
              </motion.p>
            </div>
          </div>

          <ol className="relative z-10 mt-10 flex max-w-3xl flex-wrap items-start justify-center gap-x-3 gap-y-5 sm:gap-x-5">
            {JOURNEY.map((label, i) => (
              <motion.li
                key={label}
                className="flex items-center gap-3 sm:gap-5"
                initial={{ opacity: 0, y: 24, scale: 0.8 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: at(2.9 + i * 0.35), type: "spring", stiffness: 240, damping: 18 }}
              >
                <span className="flex w-24 flex-col items-center gap-2 text-center">
                  <span className="text-lime-300 drop-shadow-[0_0_10px_rgba(163,230,53,0.8)]"><JourneyIcon index={i} /></span>
                  <span className="text-xs font-medium leading-4 text-emerald-50">{label}</span>
                </span>
                {i < JOURNEY.length - 1 && <span aria-hidden="true" className="hidden text-2xl text-emerald-400 sm:block">›</span>}
              </motion.li>
            ))}
          </ol>

          <div className="absolute bottom-6 z-10 flex w-56 flex-col items-center gap-2">
            <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
              <motion.div className="h-full rounded-full bg-gradient-to-r from-lime-300 to-cyan-300" initial={{ width: "0%" }} animate={{ width: "100%" }} transition={{ duration: reduced ? 0.9 : LENGTH_MS / 1000, ease: "linear" }} />
            </div>
            <span className="text-[11px] text-emerald-100/60">Click or press any key to skip</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
