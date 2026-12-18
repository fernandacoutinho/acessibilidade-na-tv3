export const contents = [
  {
    id: "scooby-doo",
    projectId: "proj-1797469525325-zihoc",
    title: "Scooby-Doo",
    image: "/conteudos/scoobydoo.png",
    videoUrl: "/videos/scooby-doo.mp4",
    ccUrl: "/captions/CCScoobyDoo.ttml",
    cwiUrl: "/captions/CWIScoobyDoo.json",
    description: "Uma aventura cheia de mistérios para toda a família.",
    category: "Animação",
    color: "poster-purple",
    symbol: "S",
    channel: "SBT",
    episode: "Episódio 14",
    synopsis:
      "A turma do Scooby-Doo investiga um acidente misterioso nas montanhas.",
    classification: "L",
    isLive: true,
  },
  {
    id: "cheias-de-charme",
    title: "Cheias de Charme",
    image: "/conteudos/cheiasdecharme.png",
    description: "Três amigas conquistam o Brasil com sua música.",
    category: "Novela",
    color: "poster-pink",
    symbol: "♪",
    channel: "Globo",
  },
  {
    id: "o-show-da-luna",
    projectId: "proj-1797504483562-7y4gu",
    title: "O Show da Luna",
    image: "/conteudos/showdaluna.png",
    videoUrl: "/videos/show_da_luna.mp4",
    description: "Descobertas e curiosidades em grandes aventuras.",
    category: "Infantil",
    color: "poster-blue",
    symbol: "L",
    channel: "TV Brasil",
  },
  {
    id: "peixonauta",
    title: "Peixonauta",
    image: "/conteudos/peixonauta.png",
    description: "Diversão e descobertas no mundo da natureza.",
    category: "Infantil",
    color: "poster-green",
    symbol: "P",
    channel: "TV Brasil",
  },
];

export function getContentProjectId(content) {
  return content.projectId || `catalog-${content.id}`;
}
