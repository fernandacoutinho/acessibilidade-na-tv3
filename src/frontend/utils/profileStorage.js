
const PROFILES_KEY = "tv3-profiles";
const ACTIVE_PROFILE_KEY = "tv3-active-profile";

const defaultSettings = {
  captionsEnabled: true,
  captionLanguage: "Português (Brasil)",
  signLanguageEnabled: false,
  audioDescriptionEnabled: false,
};

const initialProfiles = [
  { id: "barbara", name: "Bárbara", email: "barbara@email.com", phone: "(32) 91111-2222", settings: { ...defaultSettings } },
  { id: "eros", name: "Eros", email: "", phone: "", settings: { ...defaultSettings } },
  { id: "renan", name: "Renan", email: "", phone: "", settings: { ...defaultSettings } },
  { id: "ana", name: "Ana", email: "", phone: "", settings: { ...defaultSettings } },
];

export function getProfiles() {
  try {
    const stored = localStorage.getItem(PROFILES_KEY);

    if (stored) {
      const profiles = JSON.parse(stored);

      if (Array.isArray(profiles) && profiles.length > 0) {
        return profiles;
      }
    }
  } catch (error) {
    console.error("Erro ao carregar perfis:", error);
  }

  saveProfiles(initialProfiles);
  return initialProfiles;
}

export function saveProfiles(profiles) {
  localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
}

export function getActiveProfile() {
  const profiles = getProfiles();
  const activeId = localStorage.getItem(ACTIVE_PROFILE_KEY);

  return (
    profiles.find((profile) => profile.id === activeId) ||
    profiles[0]
  );
}

export function setActiveProfile(profileId) {
  localStorage.setItem(ACTIVE_PROFILE_KEY, profileId);
}

export function createProfile(name) {
  return {
    id: `profile-${Date.now()}`,
    name,
    email: "",
    phone: "",
    settings: { ...defaultSettings },
  };
}
