
import {useState, useRef, useEffect} from "react";
import {useNavigate} from "react-router-dom";
import {
    UserRound, 
    Plus, 
    ArrowLeft, 
    Check, 
    X
} from "lucide-react";
import {
  getProfiles,
  getActiveProfile,
  saveProfiles,
  setActiveProfile,
  createProfile,
} from "../utils/profileStorage";

export default function Profiles() {
    const navigate = useNavigate();

    const [profiles, setProfiles] = useState(() => getProfiles());

    const [activeId, setActiveId] = useState(
        () => getActiveProfile()?.id
    );

    const [showForm, setShowForm] = useState(false);
    const [newName, setNewName] = useState("");

    // Referência do perfil ativo
    const activeProfileRef = useRef(null);

    // Foco automático no perfil ativo ao abrir a tela
    useEffect(() => {
        activeProfileRef.current?.focus({ preventScroll: true });
    }, []);

    // Selecionar perfil
    function selectProfile(profile) {
        setActiveProfile(profile.id);
        setActiveId(profile.id);
    }

    // Editar perfil selecionado
    function editSelectedProfile() {
        if (!activeId) return;

        setActiveProfile(activeId);
        navigate("/configuracoes");
    }

    // Navegação espacial com as setas do teclado
    function handleSpatialNavigation(event) {
        if (showForm) return;

        const directions = {
            ArrowRight: "right",
            ArrowLeft: "left",
            ArrowDown: "down",
            ArrowUp: "up",
        };

        const direction = directions[event.key];

        if (!direction) return;

        const current = event.target.closest("[data-profile-nav]");

        if (!current) return;

        event.preventDefault();

        const elements = Array.from(
        event.currentTarget.querySelectorAll("[data-profile-nav]")
        ).filter((element) => element !== current);

        const currentRect = current.getBoundingClientRect();

        const currentCenterX =
        currentRect.left + currentRect.width / 2;

        const currentCenterY =
        currentRect.top + currentRect.height / 2;

        const candidates = elements.map((element) => {
        const rect = element.getBoundingClientRect();

        return {
            element,
            centerX: rect.left + rect.width / 2,
            centerY: rect.top + rect.height / 2,
        };
    });

    let available = [];

    if (direction === "right" || direction === "left") {
        // Procura elementos na mesma linha
        available = candidates.filter((item) => {
            const horizontalDifference = item.centerX - currentCenterX;

            const sameRow = Math.abs(item.centerY - currentCenterY) < 35;

            return (
            sameRow &&
            (direction === "right"
                ? horizontalDifference > 5
                : horizontalDifference < -5)
            );
        });

        // Escolhe o elemento horizontalmente mais próximo
        available.sort((a, b) => {
            const distanceA = Math.abs(a.centerX - currentCenterX);
            const distanceB = Math.abs(b.centerX - currentCenterX);

            return distanceA - distanceB;
        });
    } 
    else {
        // Procura elementos acima ou abaixo
        const verticalCandidates = candidates.filter((item) => {
            const difference = item.centerY - currentCenterY;

            return direction === "down"
            ? difference > 5
            : difference < -5;
        });

        if (verticalCandidates.length === 0) return;

        // Identifica a próxima linha na direção desejada
        const closestDistance = Math.min(
            ...verticalCandidates.map((item) =>
            Math.abs(item.centerY - currentCenterY)
            )
        );

        const nextRow = verticalCandidates.filter((item) =>
            Math.abs(
            Math.abs(item.centerY - currentCenterY) - closestDistance
            ) < 15
        );

        // Escolhe o elemento mais próximo horizontalmente
        available = nextRow.sort((a, b) => {
            const distanceA = Math.abs(a.centerX - currentCenterX);
            const distanceB = Math.abs(b.centerX - currentCenterX);

            return distanceA - distanceB;
        });
    }

    if (available.length > 0) {
      available[0].element.focus();
    }
}

    // Adicionar perfil
    function addProfile(event) {
        event.preventDefault();

        const name = newName.trim();

        if (!name) return;

        const alreadyExists = profiles.some(
        (profile) =>
            profile.name.toLowerCase() === name.toLowerCase()
        );

        if (alreadyExists) {
        alert("Já existe um perfil com esse nome.");
        return;
        }

        const newProfile = createProfile(name);
        const updatedProfiles = [...profiles, newProfile];

        setProfiles(updatedProfiles);
        saveProfiles(updatedProfiles);

        setNewName("");
        setShowForm(false);
    }

    return (
        <main className="profiles-screen">
        <header className="profiles-header">
            <button
            className="back-button"
            onClick={() => navigate("/")}
            aria-label="Voltar"
            >
            <ArrowLeft size={22} />
            </button>

            <div className="brand">
            <span className="brand-symbol">
                <UserRound size={24} />
            </span>

            <span>
                TV3<span className="brand-plus">+</span>
            </span>
            </div>
        </header>

        <section
            className="profiles-content"
            onKeyDown={handleSpatialNavigation}
        >
            <span className="eyebrow">
            SUA EXPERIÊNCIA, SEU PERFIL
            </span>

            <h1>Quem está assistindo?</h1>

            <p>
            Selecione seu perfil para acessar suas preferências
            e conteúdos personalizados.
            </p>

            <div className="profiles-grid">
            {profiles.map((profile) => (
                <article
                key={profile.id}
                ref={
                    activeId === profile.id
                    ? activeProfileRef
                    : null
                }
                role="button"
                tabIndex={0}
                data-profile-nav
                aria-pressed={activeId === profile.id}
                aria-label={`Selecionar perfil ${profile.name}`}
                className={`profile-card ${
                    activeId === profile.id ? "profile-active" : ""
                }`}
                onClick={() => selectProfile(profile)}
                onKeyDown={(event) => {
                    if (
                    event.key === "Enter" ||
                    event.key === " "
                    ) {
                    event.preventDefault();
                    selectProfile(profile);
                    }
                }}
                >
                <div className="profile-avatar">
                    <UserRound size={42} />
                </div>

                <h3>{profile.name}</h3>

                {activeId === profile.id && (
                    <span className="active-profile-label">
                    <Check size={13} />
                    Perfil atual
                    </span>
                )}
                </article>
            ))}

            <button
                type="button"
                data-profile-nav
                className="add-profile-card"
                onClick={() => setShowForm(true)}
            >
                <span className="add-profile-icon">
                <Plus size={35} />
                </span>

                <strong>Adicionar perfil</strong>
            </button>
            </div>

            <div className="profile-edit-bottom">
            <button
                type="button"
                data-profile-nav
                onClick={editSelectedProfile}
                disabled={!activeId}
            >
                Editar perfil
            </button>
            </div>

            {showForm && (
            <form
                className="new-profile-form"
                onSubmit={addProfile}
            >
                <div className="new-profile-heading">
                <h2>Novo perfil</h2>

                <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    aria-label="Fechar"
                >
                    <X size={20} />
                </button>
                </div>

                <label htmlFor="new-profile-name">
                Nome do perfil
                </label>

                <input
                id="new-profile-name"
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
                placeholder="Digite o nome"
                maxLength={30}
                autoFocus
                required
                />

                <button type="submit" className="primary-button">
                <Plus size={17} />
                Criar perfil
                </button>
            </form>
            )}
        </section>
        </main>
    );
}