
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { getActiveProfile } from "../utils/profileStorage";
import {
  ArrowLeft,
  Search,
  UserRound,
  Radio,
  Play,
  ChevronRight,
} from "lucide-react";

const channels = [
  { name: "Globo", logo: "G", color: "channel-globo" },
  { name: "SBT", logo: "SBT", color: "channel-sbt" },
  { name: "RedeTV!", logo: "!", color: "channel-redetv" },
  { name: "TV Cultura", logo: "C", color: "channel-cultura" },
  { name: "Record", logo: "R", color: "channel-record" },
  { name: "Futura", logo: "F", color: "channel-futura" },
];

const contents = [
  {
    title: "Scooby-Doo",
    description: "Uma aventura cheia de mistérios para toda a família.",
    category: "Animação",
    color: "poster-purple",
    symbol: "S",
  },
  {
    title: "Cheias de Charme",
    description: "Três amigas conquistam o Brasil com sua música.",
    category: "Novela",
    color: "poster-pink",
    symbol: "♪",
  },
  {
    title: "O Show da Luna",
    description: "Descobertas e curiosidades em grandes aventuras.",
    category: "Infantil",
    color: "poster-blue",
    symbol: "L",
  },
  {
    title: "Peixonauta",
    description: "Diversão e descobertas no mundo da natureza.",
    category: "Infantil",
    color: "poster-green",
    symbol: "P",
  },
];

export default function TV3Home() {
  const navigate = useNavigate();
  const profile = getActiveProfile();
  const [activeTab, setActiveTab] = useState("Tela inicial");
  const [selectedChannel, setSelectedChannel] = useState("Globo");
  const [notice, setNotice] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");

  const visibleContents = contents.filter((item) =>
    item.title.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <main className="tv3-screen">
      <header className="tv3-header">
        <button
          className="back-button"
          onClick={() => navigate("/")}
          aria-label="Voltar aos aplicativos"
        >
          <ArrowLeft size={21} />
        </button>

        <div className="brand">
          <span className="brand-symbol"><Radio size={24} /></span>
          <span>TV3<span className="brand-plus">+</span></span>
        </div>

        <nav className="tv3-navigation">
          {["Tela inicial", "Guia de conteúdos", "Programação completa"].map(
            (tab) => (
              <button
                key={tab}
                className={activeTab === tab ? "nav-link active" : "nav-link"}
                onClick={() => setActiveTab(tab)}
              >
                {tab}
              </button>
            )
          )}
        </nav>

        <div className="header-actions">
          <button
            className="icon-button"
            aria-label="Pesquisar"
            onClick={() => setSearchOpen(!searchOpen)}
          >
            <Search size={22} />
          </button>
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

      {searchOpen && (
        <div className="search-bar">
          <Search size={19} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Pesquisar conteúdos..."
            autoFocus
          />
          <button onClick={() => { setSearch(""); setSearchOpen(false); }}>
            Fechar
          </button>
        </div>
      )}

      <section className="tv3-welcome">
        <span className="eyebrow">BEM-VINDA À TV 3+</span>
        <h1>
          {activeTab === "Tela inicial"
            ? "O que vamos assistir hoje?"
            : activeTab}
        </h1>
        <p>Descubra conteúdos e escolha como deseja assistir.</p>
      </section>

      {activeTab === "Tela inicial" && (
        <section className="channels-section">
          <div className="section-heading">
            <h2>Canais ao vivo</h2>
            <span className="live-indicator"><span /> AO VIVO</span>
          </div>

          <div className="channels-row">
            {channels.map((channel) => (
              <button
                key={channel.name}
                className={`channel-card ${channel.color} ${
                  selectedChannel === channel.name ? "channel-selected" : ""
                }`}
                onClick={() => {
                  setSelectedChannel(channel.name);
                  setNotice(`Canal selecionado: ${channel.name}`);
                }}
              >
                <strong>{channel.logo}</strong>
                <span>{channel.name}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="content-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">
              {activeTab === "Programação completa"
                ? "PROGRAMAÇÃO"
                : "SELECIONADOS PARA VOCÊ"}
            </span>
            <h2>
              {activeTab === "Tela inicial"
                ? "Seus favoritos esperam por você"
                : activeTab === "Guia de conteúdos"
                  ? "Explore os conteúdos"
                  : "Em destaque na programação"}
            </h2>
          </div>
          <button className="text-button" onClick={() => setNotice("Exibindo todos os conteúdos disponíveis.")}>
            Ver mais <ChevronRight size={17} />
          </button>
        </div>

        <div className="content-grid">
          {visibleContents.map((item) => (
            <button
              key={item.title}
              className={`content-card ${item.color}`}
              onClick={() => setNotice(`${item.title} selecionado. O player será implementado em uma próxima etapa.`)}
            >
              <span className="poster-symbol">{item.symbol}</span>
              <span className="poster-category">{item.category}</span>
              <span className="poster-title">{item.title}</span>
              <span className="poster-description">{item.description}</span>
              <span className="poster-play"><Play size={15} fill="currentColor" /></span>
            </button>
          ))}
          {visibleContents.length === 0 && (
            <p>Nenhum conteúdo encontrado.</p>
          )}
        </div>
      </section>

      <footer className="tv3-footer">
        <span>TV 3+ · Uma experiência de televisão para todos.</span>
        <span>Seu conteúdo, suas escolhas.</span>
      </footer>

      {notice && (
        <div className="notice" role="status">
          <span>{notice}</span>
          <button onClick={() => setNotice("")}>Fechar</button>
        </div>
      )}
    </main>
  );
}
