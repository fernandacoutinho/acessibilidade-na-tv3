import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { UserRound } from "lucide-react";
import { getActiveProfile } from "../utils/profileStorage";

export default function ProfileMenu() {
  const navigate = useNavigate();
  const profile = getActiveProfile();
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    function closeMenu(event) {
      if (event.type === "keydown" && event.key !== "Escape") return;
      if (event.type === "mousedown" && menuRef.current?.contains(event.target)) return;
      setOpen(false);
    }

    document.addEventListener("mousedown", closeMenu);
    document.addEventListener("keydown", closeMenu);
    return () => {
      document.removeEventListener("mousedown", closeMenu);
      document.removeEventListener("keydown", closeMenu);
    };
  }, []);

  function choose(destination) {
    setOpen(false);
    navigate(destination);
  }

  return (
    <div className="profile-menu" ref={menuRef}>
      <button
        type="button"
        className="profile-link"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <span>
          {profile?.name || "Bárbara"}
          <small>Ver perfil</small>
        </span>
        <UserRound size={31} />
      </button>

      {open && (
        <div className="profile-dropdown" role="menu">
          <button type="button" role="menuitem" onClick={() => choose("/perfis")}>
            Trocar perfil
          </button>
          <button type="button" role="menuitem" onClick={() => choose("/configuracoes")}>
            Configurações
          </button>
        </div>
      )}
    </div>
  );
}
