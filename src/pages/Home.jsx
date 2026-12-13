
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { getActiveProfile } from "../utils/profileStorage";
import {
  Menu,
  UserRound,
  Tv,
  Play,
  ChevronRight,
  Settings2,
  Clapperboard,
  Accessibility,
} from "lucide-react";

const apps = [
  { name: "TV 3+", color: "app-tv3", icon: "TV3+" },
  { name: "NETFLIX", color: "app-netflix", icon: "N" },
  { name: "HBO MAX", color: "app-hbo", icon: "HBO" },
  { name: "YouTube", color: "app-youtube", icon: "▶" },
  { name: "Disney+", color: "app-disney", icon: "Disney+" },
];

export default function Home() {
    const navigate = useNavigate();
    const profile = getActiveProfile();
    const [notice, setNotice] = useState("");

    function openApp(appName) {
        if (appName === "TV 3+") {
        navigate("/tv3");
        return;
        }

        setNotice(`${appName}: aplicativo demonstrativo, ainda não integrado.`);
    }

    return (
        <main className="launcher-screen">
        <header className="launcher-header">
            <button
            className="icon-button"
            aria-label="Menu"
            onClick={() => setNotice("Menu de navegação em desenvolvimento.")}
            >
            <Menu size={27} />
            </button>

            <div className="brand">
            <span className="brand-symbol"><Tv size={25} /></span>
            <span>TV3<span className="brand-plus">+</span></span>
            </div>

            <button className="user-button" onClick={() => navigate("/perfis")}>
                <span className="user-greeting">
                    <small>Bem-vinda,</small>
                    <strong>{profile?.name || "Bárbara"}</strong>
                </span>

                <span className="avatar">
                    <UserRound size={29} />
                </span>
            </button>
        </header>

        <section className="launcher-intro">
            <span className="eyebrow">SUA EXPERIÊNCIA DE ENTRETENIMENTO</span>
            <h1>Bem-vinda ao seu universo de conteúdo.</h1>
            <p>
            Seus programas, filmes e canais favoritos em um só lugar.
            Uma experiência feita para todos.
            </p>
        </section>

        <section className="apps-section">
            <div className="section-heading">
            <div>
                <span className="eyebrow">PLATAFORMAS</span>
                <h2>Seus aplicativos</h2>
            </div>
            <button
                className="text-button"
                onClick={() => setNotice("Gerenciamento de aplicativos em desenvolvimento.")}
            >
                <Settings2 size={17} /> Gerenciar
            </button>
            </div>

            <div className="app-grid">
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
        </section>

        <section className="launcher-feature">
            <div className="feature-copy">
            <span className="eyebrow">CONHEÇA A TV 3+</span>
            <h2>Entretenimento sem barreiras.</h2>
            <p>
                Explore uma experiência de televisão que valoriza
                a acessibilidade e respeita as preferências de cada pessoa.
            </p>
            <button className="primary-button" onClick={() => navigate("/tv3")}>
                <Play size={18} fill="currentColor" />
                Explorar TV 3+
                <ChevronRight size={18} />
            </button>
            </div>

            <div className="feature-art">
            <div className="feature-orbit orbit-one" />
            <div className="feature-orbit orbit-two" />
            <div className="feature-logo">TV3<span>+</span></div>
            <div className="feature-accessibility">
                <Accessibility size={18} />
                <span>Conteúdo para todos</span>
            </div>
            <Clapperboard className="feature-clapper" size={56} />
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
