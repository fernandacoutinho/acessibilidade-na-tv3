import { useCallback, useEffect, useRef, useState } from "react";
import { Star } from "lucide-react";

import {
  accessibilityFeedbackQuestions,
  accessibilityResourceLabels,
  interactiveCardTiming,
} from "../data/interactiveCards";
import { saveMockInteractiveCardFeedback } from "../services/mockInteractiveCardFeedback";

export default function InteractivePlayerCards({
  contentId,
  videoRef,
  activeResource,
  activation,
  onExplore,
}) {
  const [card, setCard] = useState(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [commentOpen, setCommentOpen] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [timerPaused, setTimerPaused] = useState(false);
  const [shortcutRevealed, setShortcutRevealed] = useState(false);
  const cardRef = useRef(null);
  const activeResourceRef = useRef(activeResource);
  const activationTimerRef = useRef(null);
  const dismissalTimerRef = useRef(null);
  const remainingTimeRef = useRef(interactiveCardTiming.visibleDurationMs);
  const timerStartedAtRef = useRef(0);
  const pointerInsideRef = useRef(false);
  const focusInsideRef = useRef(false);
  const cardSequenceRef = useRef(0);

  useEffect(() => {
    cardRef.current = card;
    activeResourceRef.current = activeResource;
  }, [activeResource, card]);

  const showCard = useCallback((type, resource) => {
    cardSequenceRef.current += 1;
    setRating(0);
    setComment("");
    setCommentOpen(false);
    setFeedbackMessage("");
    setTimerPaused(false);
    setCard({
      id: `${contentId}-${Date.now()}-${cardSequenceRef.current}`,
      type,
      resource,
    });
  }, [contentId]);

  useEffect(() => {
    function handleShortcut(event) {
      if (
        event.key !== "5" ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.repeat
      ) return;

      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.closest("input, textarea, select, [role='textbox']"))
      ) return;

      event.preventDefault();
      setShortcutRevealed(true);
      showCard("feedback", activeResourceRef.current);
    }

    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [showCard]);

  const pauseDismissalTimer = useCallback(() => {
    if (dismissalTimerRef.current !== null) {
      window.clearTimeout(dismissalTimerRef.current);
      dismissalTimerRef.current = null;
      remainingTimeRef.current = Math.max(
        0,
        remainingTimeRef.current - (Date.now() - timerStartedAtRef.current)
      );
    }
    setTimerPaused(true);
  }, []);

  const resumeDismissalTimer = useCallback(() => {
    if (
      !cardRef.current ||
      dismissalTimerRef.current !== null ||
      pointerInsideRef.current ||
      focusInsideRef.current
    ) {
      return;
    }

    setTimerPaused(false);
    timerStartedAtRef.current = Date.now();
    dismissalTimerRef.current = window.setTimeout(() => {
      dismissalTimerRef.current = null;
      setCard(null);
    }, remainingTimeRef.current);
  }, []);

  useEffect(() => {
    if (!card) return undefined;

    remainingTimeRef.current = interactiveCardTiming.visibleDurationMs;
    if (!pointerInsideRef.current && !focusInsideRef.current) {
      resumeDismissalTimer();
    }

    return () => {
      if (dismissalTimerRef.current !== null) {
        window.clearTimeout(dismissalTimerRef.current);
        dismissalTimerRef.current = null;
      }
    };
  }, [card, resumeDismissalTimer]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;

    function handleVideoEnded() {
      if (!shortcutRevealed) return;
      showCard("recommendation", activeResourceRef.current);
    }

    function handleVideoPlay() {
      if (cardRef.current?.type === "recommendation") {
        setCard(null);
      }
    }

    video.addEventListener("ended", handleVideoEnded);
    video.addEventListener("play", handleVideoPlay);

    return () => {
      video.removeEventListener("ended", handleVideoEnded);
      video.removeEventListener("play", handleVideoPlay);
    };
  }, [showCard, shortcutRevealed, videoRef]);

  useEffect(() => {
    if (!activation || !shortcutRevealed) return undefined;

    if (activationTimerRef.current !== null) {
      window.clearTimeout(activationTimerRef.current);
    }

    activationTimerRef.current = window.setTimeout(() => {
      activationTimerRef.current = null;
      showCard("feedback", activation.resource);
    }, interactiveCardTiming.feedbackDelayMs);

    return () => {
      if (activationTimerRef.current !== null) {
        window.clearTimeout(activationTimerRef.current);
        activationTimerRef.current = null;
      }
    };
  }, [activation, shortcutRevealed, showCard]);

  useEffect(() => () => {
    if (activationTimerRef.current !== null) {
      window.clearTimeout(activationTimerRef.current);
    }
    if (dismissalTimerRef.current !== null) {
      window.clearTimeout(dismissalTimerRef.current);
    }
  }, []);

  function persistFeedback(nextRating, nextComment) {
    if (!card || card.type !== "feedback") return;

    try {
      saveMockInteractiveCardFeedback({
        id: card.id,
        contentId,
        resource: card.resource,
        rating: nextRating,
        comment: nextComment,
        submittedAt: new Date().toISOString(),
      });
      setFeedbackMessage("Obrigado pelo feedback!");
      return true;
    } catch {
      setFeedbackMessage("Não foi possível salvar o feedback neste navegador.");
      return false;
    }
  }

  function handleRatingChange(value) {
    setRating(value);
    const saved = persistFeedback(value, comment);
    if (saved && !commentOpen) setCard(null);
  }

  function handleCommentSubmit(event) {
    event.preventDefault();
    if (!comment.trim()) return;
    if (persistFeedback(rating, comment.trim())) {
      setCommentOpen(false);
      setCard(null);
    }
  }

  function handlePointerEnter() {
    pointerInsideRef.current = true;
    pauseDismissalTimer();
  }

  function handlePointerLeave() {
    pointerInsideRef.current = false;
    if (!focusInsideRef.current) resumeDismissalTimer();
  }

  function handleFocusCapture() {
    focusInsideRef.current = true;
    pauseDismissalTimer();
  }

  function handleBlurCapture(event) {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    focusInsideRef.current = false;
    if (!pointerInsideRef.current) resumeDismissalTimer();
  }

  if (!card) return null;

  const isRecommendation = card.type === "recommendation";
  const resourceLabel = accessibilityResourceLabels[card.resource];
  const recommendationTitle = resourceLabel
    ? `Continue assistindo com ${resourceLabel}!`
    : "Continue explorando a programação!";

  return (
    <section
      className="interactive-player-card-position"
      aria-label={isRecommendation ? "Sugestão de conteúdo" : "Avaliação de acessibilidade"}
      aria-live="polite"
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onFocusCapture={handleFocusCapture}
      onBlurCapture={handleBlurCapture}
    >
      <div
        className={`interactive-player-card-shell${timerPaused ? " timer-paused" : ""}`}
        style={{ "--card-duration": `${interactiveCardTiming.visibleDurationMs}ms` }}
      >
        <div className="interactive-player-card">
          {isRecommendation ? (
            <>
              <h2>{recommendationTitle}</h2>
              <p>Explore outros conteúdos da emissora com recursos de acessibilidade.</p>
              <button
                type="button"
                className="interactive-card-explore"
                onClick={onExplore}
              >
                Explorar
              </button>
            </>
          ) : (
            <>
              <h2>{accessibilityFeedbackQuestions[card.resource] || "O que você achou deste recurso?"}</h2>
              <div className="interactive-card-rating" role="group" aria-label="Avalie de uma a cinco estrelas">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    className="interactive-card-star"
                    aria-label={`${value} ${value === 1 ? "estrela" : "estrelas"}`}
                    aria-pressed={rating === value}
                    onClick={() => handleRatingChange(value)}
                  >
                    <Star
                      size={42}
                      fill={rating >= value ? "currentColor" : "none"}
                    />
                  </button>
                ))}
              </div>
              {feedbackMessage && (
                <p className="interactive-card-feedback-message" role="status">
                  {feedbackMessage}
                </p>
              )}
              {!commentOpen ? (
                <button
                  type="button"
                  className="interactive-card-comment-trigger"
                  onClick={() => setCommentOpen(true)}
                >
                  Adicionar comentário
                </button>
              ) : (
                <form className="interactive-card-comment-form" onSubmit={handleCommentSubmit}>
                  <label htmlFor={`interactive-comment-${card.id}`}>Seu comentário</label>
                  <textarea
                    id={`interactive-comment-${card.id}`}
                    value={comment}
                    maxLength={500}
                    onChange={(event) => setComment(event.target.value)}
                    autoFocus
                  />
                  <div className="interactive-card-comment-actions">
                    <button type="submit" disabled={!comment.trim()}>
                      Enviar
                    </button>
                    <button type="button" onClick={() => setCommentOpen(false)}>
                      Cancelar
                    </button>
                  </div>
                </form>
              )}
              <p className="interactive-card-mock-note">
                Feedback de demonstração salvo somente neste navegador.
              </p>
            </>
          )}
        </div>
        <svg
          className="interactive-card-countdown"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="interactive-card-gradient" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#9b5cff" />
              <stop offset="100%" stopColor="#46dce8" />
            </linearGradient>
          </defs>
          <rect x="1" y="1" width="98" height="98" rx="8" pathLength="100" />
        </svg>
      </div>
    </section>
  );
}
