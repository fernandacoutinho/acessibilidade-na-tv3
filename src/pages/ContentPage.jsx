import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Captions,
  Check,
  ChevronRight,
  Play,
  Radio,
  UserRound,
} from "lucide-react";

import { getActiveProfile } from "../utils/profileStorage";
import { contents } from "../data/contents";
import IMSCRenderer from "../components/IMSCRenderer";
import CWIRenderer from "../components/CWIRenderer";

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

    const profile = getActiveProfile();

    const [notice, setNotice] = useState("");
    const [showAdditionalInfo, setShowAdditionalInfo] = useState(false);
    const [captionMode, setCaptionMode] = useState("cc");
    const [showCaptionMenu, setShowCaptionMenu] = useState(false);

    const content = contents.find((item) => item.id === contentId);

    const previousTab = location.state?.fromTab || "Guia de conteúdos";

    useEffect(() => {
        setCaptionMode(content?.ccUrl ? "cc" : null);
        setShowCaptionMenu(false);
    }, [contentId]);

    function goBackToCatalog() {
        navigate("/tv3", {
        state: { activeTab: previousTab },
        });
    }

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
            <button className="back-button" onClick={goBackToCatalog}>
            <ArrowLeft size={19} />
            Voltar ao catálogo
            </button>

            <section className="content-not-found">
            <h1>Conteúdo não encontrado</h1>
            <p>Não foi possível localizar o conteúdo selecionado.</p>

            <button className="primary-button" onClick={goBackToCatalog}>
                Voltar ao catálogo
            </button>
            </section>
        </main>
        );
    }

    return (
        <main className="tv3-screen content-page">
        <header className="tv3-header content-page-header">
            <button
            className="back-button"
            onClick={goBackToCatalog}
            aria-label="Voltar ao catálogo"
            >
            <ArrowLeft size={21} />
            </button>

            <div className="brand">
            <span className="brand-symbol">
                <Radio size={24} />
            </span>

            <span>
                TV3<span className="brand-plus">+</span>
            </span>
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
                controls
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
