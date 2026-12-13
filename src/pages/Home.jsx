
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getActiveProfile } from "../utils/profileStorage";
import {
  Menu,
  UserRound,
  ChevronRight,
  ChevronLeft,
} from "lucide-react";
import { contents } from "../data/contents";

const apps = [
  { name: "TV 3+", color: "app-tv3", icon: "TV3+" },
  { name: "NETFLIX", color: "app-netflix", icon: "N" },
  { name: "HBO MAX", color: "app-hbo", icon: "HBO" },
  { name: "YouTube", color: "app-youtube", icon: "▶" },
  { name: "Disney+", color: "app-disney", icon: "Disney+" },
  { name: "Globoplay", color: "app-globoplay", icon: "globoplay" },
];

const placeholderContents = [
  { id: "placeholder-1", title: "Sem conteúdo no momento" },
  { id: "placeholder-2", title: "Sem conteúdo no momento" },
  { id: "placeholder-3", title: "Sem conteúdo no momento" },
];

export default function Home() {
    const navigate = useNavigate();
    const profile = getActiveProfile();
    const [notice, setNotice] = useState("");
    const [hasMoreApps, setHasMoreApps] = useState(false);
    const [hasMoreContents, setHasMoreContents] = useState(false);
    const [hasPreviousApps, setHasPreviousApps] = useState(false);
    const [hasPreviousContents, setHasPreviousContents] = useState(false);
    const appGridRef = useRef(null);
    const watchGridRef = useRef(null);

    useEffect(() => {
        const appGrid = appGridRef.current;
        if (!appGrid) return;

        function updateScrollCue() {
            setHasMoreApps(
                appGrid.scrollLeft + appGrid.clientWidth < appGrid.scrollWidth - 1
            );
            setHasPreviousApps(appGrid.scrollLeft > 1);
        }

        updateScrollCue();
        appGrid.addEventListener("scroll", updateScrollCue);
        window.addEventListener("resize", updateScrollCue);

        return () => {
            appGrid.removeEventListener("scroll", updateScrollCue);
            window.removeEventListener("resize", updateScrollCue);
        };
    }, []);

    useEffect(() => {
        const watchGrid = watchGridRef.current;
        if (!watchGrid) return;

        function updateScrollCue() {
            setHasMoreContents(
                watchGrid.scrollLeft + watchGrid.clientWidth < watchGrid.scrollWidth - 1
            );
            setHasPreviousContents(watchGrid.scrollLeft > 1);
        }

        updateScrollCue();
        watchGrid.addEventListener("scroll", updateScrollCue);
        window.addEventListener("resize", updateScrollCue);

        return () => {
            watchGrid.removeEventListener("scroll", updateScrollCue);
            window.removeEventListener("resize", updateScrollCue);
        };
    }, []);

    function openApp(appName) {
        if (appName === "TV 3+") {
        navigate("/tv3");
        return;
        }

        setNotice(`${appName}: aplicativo demonstrativo, ainda não integrado.`);
    }

    function scrollMoreApps() {
        const appGrid = appGridRef.current;
        appGrid?.scrollBy({
            left: appGrid.clientWidth * 0.8,
            behavior: "smooth",
        });
    }

    function scrollPreviousApps() {
        const appGrid = appGridRef.current;
        appGrid?.scrollBy({
            left: appGrid.clientWidth * -0.8,
            behavior: "smooth",
        });
    }

    function scrollMoreContents() {
        const watchGrid = watchGridRef.current;
        watchGrid?.scrollBy({
            left: watchGrid.clientWidth * 0.8,
            behavior: "smooth",
        });
    }

    function scrollPreviousContents() {
        const watchGrid = watchGridRef.current;
        watchGrid?.scrollBy({
            left: watchGrid.clientWidth * -0.8,
            behavior: "smooth",
        });
    }

    return (
        <main className="launcher-screen">
        <header className="launcher-header">
            <button
            className="icon-button"
            aria-label="Menu"
            onClick={() => setNotice("Menu de navegação em desenvolvimento.")}
            >
            <Menu size={34} />
            </button>

            <button className="user-button" onClick={() => navigate("/perfis")}>
                <span className="user-greeting">
                    <small>Bem-vinda,</small>
                    <strong>{profile?.name || "Bárbara"}</strong>
                </span>

                <span className="avatar">
                    <UserRound size={34} />
                </span>
            </button>
        </header>

        <section className="apps-section">
            <h1 className="home-section-title">Seus aplicativos</h1>

            <div className="app-carousel">
                <div className="app-grid" ref={appGridRef}>
                {apps.map((app) => (
                    <button
                    key={app.name}
                    className={`app-card ${app.color}`}
                    onClick={() => openApp(app.name)}
                    >
                    <span className="app-logo">{app.icon}</span>
                    {app.name === "TV 3+" && (
                        <span className="app-caption">Entrar na plataforma</span>
                    )}
                    </button>
                ))}
                </div>

                {hasMoreApps && (
                    <button
                    type="button"
                    className="app-scroll-cue app-scroll-cue-next"
                    onClick={scrollMoreApps}
                    aria-label="Ver mais aplicativos"
                    >
                    <ChevronRight size={27} />
                    </button>
                )}

                {hasPreviousApps && (
                    <button
                    type="button"
                    className="app-scroll-cue app-scroll-cue-previous"
                    onClick={scrollPreviousApps}
                    aria-label="Ver aplicativos anteriores"
                    >
                    <ChevronLeft size={27} />
                    </button>
                )}
            </div>
        </section>

        <section className="home-watch-section">
            <h2 className="home-section-title">Assista agora</h2>

            <div className="home-watch-carousel">
                <div className="home-watch-grid" ref={watchGridRef}>
                {contents.map((item) => (
                    <button
                    key={item.id}
                    className={`content-card home-content-card ${item.color}`}
                    onClick={() => navigate(`/conteudo/${item.id}`)}
                    aria-label={`Assistir ${item.title}`}
                    >
                    <span className="poster-symbol">{item.symbol}</span>
                    <span className="home-content-info">
                        <span className="poster-category">{item.category}</span>
                        <span className="poster-title">{item.title}</span>
                        <span className="poster-description">
                            {item.description}
                        </span>
                    </span>
                    </button>
                ))}

                {placeholderContents.map((item) => (
                    <div
                    key={item.id}
                    className="content-card home-content-card home-content-placeholder"
                    >
                    <span className="placeholder-icon">+</span>
                    <span className="poster-title">{item.title}</span>
                    </div>
                ))}

                </div>

                {hasMoreContents && (
                    <button
                    type="button"
                    className="home-watch-scroll-cue home-watch-scroll-cue-next"
                    onClick={scrollMoreContents}
                    aria-label="Ver mais conteúdos"
                    >
                    <ChevronRight size={27} />
                    </button>
                )}

                {hasPreviousContents && (
                    <button
                    type="button"
                    className="home-watch-scroll-cue home-watch-scroll-cue-previous"
                    onClick={scrollPreviousContents}
                    aria-label="Ver conteúdos anteriores"
                    >
                    <ChevronLeft size={27} />
                    </button>
                )}
            </div>
        </section>

        {notice && (
            <div className="notice" role="status">
            <span>{notice}</span>
            <button onClick={() => setNotice("")}>Fechar</button>
            </div>
        )}
        </main>
    );
}
