import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  Captions,
  Check,
  ChevronRight,
  Play,
  UserRound,
} from "lucide-react";

import { getActiveProfile } from "../utils/profileStorage";
import { contents } from "../data/contents";
import IMSCRenderer from "../components/IMSCRenderer";
import CWIRenderer from "../components/CWIRenderer";
import { useBackShortcut } from "../hooks/useBackShortcut";
import { useAccessibilityShortcuts } from "../hooks/useAccessibilityShortcuts";

const navigationTabs = [
  "Tela inicial",
  "Guia de conteúdos",
  "Programação completa",
];

export default function ContentPage() {
    const navigate = useNavigate();
    const location = useLocation();
    const { contentId } = useParams();
    const videoRef = useRef(null);
    const audioDescriptionRef = useRef(null);

    const profile = getActiveProfile();

    const [notice, setNotice] = useState("");
    const [showAdditionalInfo, setShowAdditionalInfo] = useState(false);
    const [captionMode, setCaptionMode] = useState("cc");
    const [showCaptionMenu, setShowCaptionMenu] = useState(false);
    const [audioDescriptionState, setAudioDescriptionState] = useState({
        contentId,
        enabled: false,
    });

    const content = contents.find((item) => item.id === contentId);
    const audioDescriptionEnabled =
        audioDescriptionState.contentId === contentId &&
        audioDescriptionState.enabled;

    const previousTab = location.state?.fromTab || "Guia de conteúdos";

    useEffect(() => {
        setCaptionMode(content?.ccUrl ? "cc" : null);
        setShowCaptionMenu(false);
        setAudioDescriptionState({ contentId, enabled: false });
    }, [contentId, content?.ccUrl, content?.adUrl]);

    useEffect(() => {
        const video = videoRef.current;
        if (!video || !content?.videoUrl) return;

        video.volume = 0.1;
        video.play().catch(() => {
            setNotice("Não foi possível iniciar a reprodução automática.");
        });
    }, [contentId, content?.videoUrl]);

    const goBackToCatalog = useCallback(() => {
        navigate("/tv3", {
        state: { activeTab: previousTab },
        });
    }, [navigate, previousTab]);

    useBackShortcut(goBackToCatalog);

    const handleAccessibilityShortcut = useCallback((feature) => {
        if (feature === "cc") {
            if (!content?.ccUrl) {
                setNotice("Este conteúdo não possui legenda convencional (CC).");
                return;
            }

            setCaptionMode((current) => current === "cc" ? null : "cc");
            return;
        }

        if (feature === "cwi") {
            if (!content?.cwiUrl) {
                setNotice("Este conteúdo não possui legenda com intenção (CWI).");
                return;
            }

            setCaptionMode((current) => current === "cwi" ? null : "cwi");
            return;
        }

        if (!content?.adUrl) {
            setNotice("Este conteúdo não possui audiodescrição (AD).");
            return;
        }

        setAudioDescriptionState((current) => ({
            contentId,
            enabled: current.contentId === contentId ? !current.enabled : true,
        }));
    }, [content, contentId]);

    useAccessibilityShortcuts(
        handleAccessibilityShortcut,
        Boolean(content)
    );

    useEffect(() => {
        const video = videoRef.current;
        const audio = audioDescriptionRef.current;

        if (!video || !audio || !content?.adUrl || !audioDescriptionEnabled) {
            audio?.pause();
            return;
        }

        function synchronizeAudio() {
            if (
                audio.readyState < 1 ||
                !Number.isFinite(video.currentTime)
            ) {
                return;
            }

            const targetTime = Number.isFinite(audio.duration)
                ? Math.min(video.currentTime, audio.duration)
                : video.currentTime;

            if (Math.abs(audio.currentTime - targetTime) > 0.25) {
                audio.currentTime = targetTime;
            }
        }

        function playAudioDescription() {
            synchronizeAudio();
            audio.play().catch(() => {
                setNotice("Não foi possível iniciar a audiodescrição.");
                setAudioDescriptionState((current) =>
                    current.contentId === contentId
                        ? { ...current, enabled: false }
                        : current
                );
            });
        }

        function pauseAudioDescription() {
            audio.pause();
        }

        video.addEventListener("play", playAudioDescription);
        video.addEventListener("pause", pauseAudioDescription);
        video.addEventListener("ended", pauseAudioDescription);
        video.addEventListener("seeking", synchronizeAudio);
        video.addEventListener("seeked", synchronizeAudio);
        video.addEventListener("timeupdate", synchronizeAudio);
        audio.addEventListener("loadedmetadata", synchronizeAudio);

        if (!video.paused) {
            playAudioDescription();
        }

        return () => {
            video.removeEventListener("play", playAudioDescription);
            video.removeEventListener("pause", pauseAudioDescription);
            video.removeEventListener("ended", pauseAudioDescription);
            video.removeEventListener("seeking", synchronizeAudio);
            video.removeEventListener("seeked", synchronizeAudio);
            video.removeEventListener("timeupdate", synchronizeAudio);
            audio.removeEventListener("loadedmetadata", synchronizeAudio);
            audio.pause();
        };
    }, [audioDescriptionEnabled, content?.adUrl, contentId]);

    function selectCaptionMode(mode) {
        setCaptionMode((current) =>
            current === mode ? null : mode
        );
        setShowCaptionMenu(false);
    }

    function openTab(tab) {
        navigate("/tv3", {
        state: { activeTab: tab },
        });
    }

    function playFromStart() {
        if (!videoRef.current) return;

        videoRef.current.currentTime = 0;

        videoRef.current.play().catch(() => {
            setNotice("Não foi possível iniciar a reprodução do vídeo.");
        });
    }

    if (!content) {
        return (
        <main className="tv3-screen content-page">
            <section className="content-not-found">
            <h1>Conteúdo não encontrado</h1>
            <p>Não foi possível localizar o conteúdo selecionado.</p>
            </section>
        </main>
        );
    }

    return (
        <main className="tv3-screen content-page">
        <header className="tv3-header content-page-header">
            <div className="content-channel-brand">
            <span className="content-channel-logo">G</span>
            <span>{content.channel || "Globo"}</span>
            </div>

            <nav className="tv3-navigation" aria-label="Navegação principal">
            {navigationTabs.map((tab) => (
                <button
                key={tab}
                className={
                    tab === previousTab ? "nav-link active" : "nav-link"
                }
                onClick={() => openTab(tab)}
                >
                {tab}
                </button>
            ))}
            </nav>

            <div className="header-actions">
            <button
                className="profile-link"
                onClick={() => navigate("/perfis")}
            >
                <span>
                {profile?.name || "Bárbara"}
                <small>Ver perfil</small>
                </span>

                <UserRound size={31} />
            </button>
            </div>
        </header>

        <section className="content-detail-layout">
            <div className="content-player-column">
            <div
            className="content-video-wrapper"
            style={{
                position: "relative",
                width: "100%",
                aspectRatio: "16 / 9",
                overflow: "hidden",
                background: "#000",
                borderRadius: "17px",
            }}
            >
            
            {content.videoUrl ? (
            <>
                <video
                ref={videoRef}
                className="content-video"
                autoPlay
                muted
                preload="metadata"
                playsInline
                aria-label={`Vídeo de ${content.title}`}
                style={{
                    width: "100%",
                    height: "100%",
                    display: "block",
                    objectFit: "contain",
                }}
                >
                <source src={content.videoUrl} type="video/mp4" />

                Seu navegador não suporta a reprodução de vídeos.
                </video>

                {captionMode === "cc" && content.ccUrl && (
                <IMSCRenderer
                    captionUrl={content.ccUrl}
                    videoRef={videoRef}
                />
                )}

                {captionMode === "cwi" && content.cwiUrl && (
                <CWIRenderer
                    captionUrl={content.cwiUrl}
                    videoRef={videoRef}
                />
                )}
            </>
            ) : (
            <div
                className="content-video-unavailable"
                style={{
                width: "100%",
                height: "100%",
                minHeight: "300px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: "30px",
                color: "white",
                background: "#111",
                textAlign: "center",
                }}
            >
                <p>
                O vídeo deste conteúdo ainda não está disponível.
                </p>
            </div>
            )}

            {content.adUrl && (
                <audio
                ref={audioDescriptionRef}
                src={content.adUrl}
                preload="metadata"
                />
            )}

            <div className="caption-menu-container">
                {showCaptionMenu && (
                    <div className="caption-menu">
                    <h3>Legendas</h3>

                    <button
                        type="button"
                        disabled={!content.ccUrl}
                        className={
                        captionMode === "cc" ? "caption-option selected" : "caption-option"
                        }
                        onClick={() => selectCaptionMode("cc")}
                    >
                        <span>Português [CC]</span>
                        {captionMode === "cc" && <Check size={17} />}
                    </button>

                    <button
                        type="button"
                        disabled={!content.cwiUrl}
                        className={
                        captionMode === "cwi" ? "caption-option selected" : "caption-option"
                        }
                        onClick={() => selectCaptionMode("cwi")}
                    >
                        <span>Português [CWI]</span>

                        {captionMode === "cwi" && <Check size={17} />}
                    </button>
                    </div>
                )}

                <button
                    type="button"
                    className="caption-menu-trigger"
                    onClick={() => setShowCaptionMenu((current) => !current)}
                    aria-label="Configurações de legendas"
                    aria-expanded={showCaptionMenu}
                >
                    <Captions size={24} />
                </button>
                </div>
            </div>
            </div>

            <aside className="content-information">
            <span className="content-category-label">
                {content.isLive
                ? "AO VIVO"
                : content.category.toUpperCase()}
            </span>

            <h1>{content.title}</h1>

            {content.episode && (
                <p className="content-episode">{content.episode}</p>
            )}

            <p className="content-description">
                {content.synopsis || content.description}
            </p>

            {content.classification && (
                <span
                className="content-age-rating"
                aria-label="Classificação indicativa"
                >
                {content.classification}
                </span>
            )}

            <div className="content-information-actions">
                <button
                className="primary-button content-watch-button"
                onClick={playFromStart}
                >
                <Play size={17} fill="currentColor" />
                Assistir do início
                </button>

                <button
                className="content-more-button"
                onClick={() =>
                    setShowAdditionalInfo((current) => !current)
                }
                aria-expanded={showAdditionalInfo}
                >
                {showAdditionalInfo ? "Ver menos" : "Ver mais"}

                <ChevronRight
                    size={17}
                    className={showAdditionalInfo ? "chevron-open" : ""}
                />
                </button>
            </div>

            {showAdditionalInfo && (
                <div className="content-additional-info">
                <div>
                    <span>Categoria</span>
                    <strong>{content.category}</strong>
                </div>

                {content.channel && (
                    <div>
                    <span>Canal</span>
                    <strong>{content.channel}</strong>
                    </div>
                )}
                </div>
            )}
            </aside>
        </section>

        {notice && (
            <div className="notice" role="status">
            <span>{notice}</span>

            <button onClick={() => setNotice("")}>
                Fechar
            </button>
            </div>
        )}
        </main>
    );
}
