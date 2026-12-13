
import { useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ChevronRight,
  Play,
  Radio,
  UserRound,
} from "lucide-react";

import { getActiveProfile } from "../utils/profileStorage";
import { contents } from "../data/contents";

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

    const content = contents.find((item) => item.id === contentId);

    const previousTab = location.state?.fromTab || "Guia de conteúdos";

    function goBackToCatalog() {
        navigate("/tv3", {
        state: { activeTab: previousTab },
        });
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
            <video
            ref={videoRef}
            className="content-video"
            controls
            preload="metadata"
            playsInline
            aria-label={`Vídeo de ${content.title}`}
            >
            <source
                src="/videos/scooby-doo.mp4"
                type="video/mp4"
            />

            Seu navegador não suporta a reprodução de vídeos.
            </video>

            <p className="player-integration-note">
                O player de vídeo e as faixas de acessibilidade serão conectados
                nesta área.
            </p>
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
