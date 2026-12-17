
import { useEffect, useState } from "react";

const FALLBACK_COLORS = {
  S0: "#6B8AFF",
  S1: "#FF4D6D",
  S2: "#00F5D4",
  S3: "#00C2FF",
};

const ANTICIPATION_TIME = 3 / 30;

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function getWordMotion(word, currentTime, fontSize) {
  const start = Number(word.start);
  const end = Number(word.end);

  if (!Number.isFinite(start)) {
    return { transform: "", spoken: false };
  }

  const spoken = currentTime >= start;
  const active =
    Number.isFinite(end) &&
    end > start &&
    currentTime >= start &&
    currentTime <= end;

  const anticipating =
    !spoken && currentTime >= start - ANTICIPATION_TIME;

  let verticalMovement = 0;
  let scale = 1;

  if (active) {
    const progress = clamp(
      (currentTime - start) / (end - start),
      0,
      1
    );

    verticalMovement = -0.2 * Math.sin(Math.PI * progress);

    const emphasisScale = word.emphasis ? 1.2 : 1.15;

    scale =
      1 +
      (emphasisScale - 1) *
        Math.sin(Math.PI * progress);
  } else if (anticipating) {
    const progress = clamp(
      (currentTime - (start - ANTICIPATION_TIME)) /
        ANTICIPATION_TIME,
      0,
      1
    );

    verticalMovement = 0.05 * Math.sin(Math.PI * progress);
  }

  const transforms = [];

  if (verticalMovement !== 0) {
    transforms.push(
      `translateY(${(verticalMovement * fontSize).toFixed(2)}px)`
    );
  }

  if (scale !== 1) {
    transforms.push(`scale(${scale.toFixed(3)})`);
  }

  return {
    transform: transforms.join(" "),
    spoken,
  };
}

export default function CWIRenderer({ captionUrl, captionData, videoRef }) {
  const [cwiData, setCwiData] = useState(null);
  const [currentTime, setCurrentTime] = useState(0);

  // Carrega os dados da legenda CWI.
  useEffect(() => {
    let cancelled = false;

    async function loadCaptions() {
      setCwiData(null);

      if (captionData && Array.isArray(captionData.captions)) {
        setCwiData(captionData);
        return;
      }

      if (!captionUrl) return;

      try {
        const response = await fetch(captionUrl);

        if (!response.ok) {
          throw new Error(
            `Erro ao carregar CWI: ${response.status}`
          );
        }

        const data = await response.json();

        if (!Array.isArray(data.captions)) {
          throw new Error("Formato de legenda CWI inválido.");
        }

        if (!cancelled) {
          setCwiData(data);
        }
      } catch (error) {
        console.error("Erro ao carregar CWI:", error);
      }
    }

    loadCaptions();

    return () => {
      cancelled = true;
    };
  }, [captionData, captionUrl]);

  // Sincroniza o tempo com o vídeo.
  useEffect(() => {
    const video = videoRef?.current;

    if (!video) return;

    let animationFrameId = null;

    function updateTime() {
      setCurrentTime(video.currentTime);
    }

    function animate() {
      updateTime();

      if (!video.paused && !video.ended) {
        animationFrameId = requestAnimationFrame(animate);
      } else {
        animationFrameId = null;
      }
    }

    function startAnimation() {
      if (animationFrameId === null) {
        animationFrameId = requestAnimationFrame(animate);
      }
    }

    function stopAnimation() {
      if (animationFrameId !== null) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
      }

      updateTime();
    }

    video.addEventListener("timeupdate", updateTime);
    video.addEventListener("seeking", updateTime);
    video.addEventListener("seeked", updateTime);
    video.addEventListener("play", startAnimation);
    video.addEventListener("pause", stopAnimation);
    video.addEventListener("ended", stopAnimation);

    updateTime();

    if (!video.paused) {
      startAnimation();
    }

    return () => {
      if (animationFrameId !== null) {
        cancelAnimationFrame(animationFrameId);
      }

      video.removeEventListener("timeupdate", updateTime);
      video.removeEventListener("seeking", updateTime);
      video.removeEventListener("seeked", updateTime);
      video.removeEventListener("play", startAnimation);
      video.removeEventListener("pause", stopAnimation);
      video.removeEventListener("ended", stopAnimation);
    };
  }, [videoRef]);

  if (!cwiData || !Array.isArray(cwiData.captions)) {
    return null;
  }

  const activeBlock = cwiData.captions.find((caption) => {
    return (
      currentTime >= caption.start &&
      currentTime <= caption.end + 0.15
    );
  });

  if (
    !activeBlock ||
    !Array.isArray(activeBlock.words) ||
    activeBlock.words.length === 0
  ) {
    return null;
  }

  // Identifica a cor correspondente ao locutor.
  const speakerId =
    activeBlock.speaker_id || activeBlock.speakerId || "S0";

  const speaker = cwiData.cast?.find(
    (item) => item.id === speakerId
  );

  const speakerColor =
    speaker?.color ||
    FALLBACK_COLORS[speakerId] ||
    "#FFFFFF";

  return (
    <div
      className="cwi-caption-overlay"
      aria-live="off"
      style={{
        position: "absolute",
        bottom: "6%",
        left: 0,
        width: "100%",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        zIndex: 5,
        pointerEvents: "none",
        boxSizing: "border-box",
        padding: "0 24px",
      }}
    >
      <div
        style={{
          maxWidth: "92%",
          padding: "10px 20px",
          display: "flex",
          justifyContent: "center",
          alignItems: "baseline",
          flexWrap: "wrap",
          columnGap: "8px",
          rowGap: "5px",
          backgroundColor: "rgba(0, 0, 0, 0.90)",
        }}
      >
        {activeBlock.words.map((word, index) => {
          if (!word?.text) return null;

          const fontSize =
            30 * (Number(word.size) || 1);

          const motion = getWordMotion(
            word,
            currentTime,
            fontSize
          );

          return (
            <span
              key={`${activeBlock.id}-${index}`}
              style={{
                display: "inline-block",
                color: motion.spoken
                  ? speakerColor
                  : "#FFFFFF",
                fontFamily: "'Noto Sans', sans-serif",
                fontSize: `${fontSize}px`,
                fontWeight: word.weight || 500,
                lineHeight: 1.2,
                letterSpacing: "-0.015em",
                transform: motion.transform,
                transformOrigin: "center bottom",
                transition: "color 0.08s linear",
                willChange: "transform, color",
              }}
            >
              {word.text}
            </span>
          );
        })}
      </div>
    </div>
  );
}
