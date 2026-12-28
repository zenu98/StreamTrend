"use client";

import { useEffect, useState } from "react";

// after초가 지나면 text로 바뀜 (시간 순서대로 적기)
const STEPS = [
  { after: 0, text: "불러오는 중..." },
  { after: 4, text: "불러 올 데이터가 많나봐요..." },
  { after: 8, text: "조금만 더 기다려 주세요..." },
];

export function LoadingLabel() {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const timers = STEPS.slice(1).map((s, i) =>
      setTimeout(() => setStep(i + 1), s.after * 1000),
    );
    return () => timers.forEach(clearTimeout);
  }, []);

  return <p className="text-xs text-white/40">{STEPS[step].text}</p>;
}
