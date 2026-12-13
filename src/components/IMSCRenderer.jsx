
import { useEffect, useRef } from "react";
import imsc from "imsc/dist/imsc.all.min.js";

export default function IMSCRenderer({ captionUrl, videoRef }) {
  const subtitlesContainerRef = useRef(null);
  const ttmlDocRef = useRef(null);

  useEffect(() => {
    const video = videoRef?.current;
    const container = subtitlesContainerRef.current;

    if (!video || !container) return;

    // Limpa as legendas quando não houver arquivo selecionado.
    if (!captionUrl) {
      container.innerHTML = "";
      ttmlDocRef.current = null;
      return;
    }

    let isMounted = true;

    // Renderiza a legenda correspondente ao tempo atual do vídeo.
    const renderCaptions = () => {
      if (!ttmlDocRef.current || !isMounted) return;

      try {
        const currentTime = video.currentTime;

        const isd = imsc.generateISD(
          ttmlDocRef.current,
          currentTime
        );

        container.innerHTML = "";

        imsc.renderHTML(isd, container);
      } catch (error) {
        console.error(
          "Erro ao renderizar legenda TTML:",
          error
        );
      }
    };

    // Carrega e interpreta o arquivo TTML.
    const loadCaptions = async () => {
      try {
        const response = await fetch(captionUrl);

        if (!response.ok) {
          throw new Error(
            `Não foi possível carregar a legenda: ${response.status}`
          );
        }

        const xmlString = await response.text();

        if (!isMounted) return;

        ttmlDocRef.current = imsc.fromXML(xmlString);

        renderCaptions();
      } catch (error) {
        console.error("Erro ao carregar arquivo TTML:", error);
      }
    };

    // Atualiza as legendas durante a reprodução e navegação no vídeo.
    video.addEventListener("timeupdate", renderCaptions);
    video.addEventListener("seeked", renderCaptions);

    loadCaptions();

    return () => {
      isMounted = false;

      video.removeEventListener("timeupdate", renderCaptions);
      video.removeEventListener("seeked", renderCaptions);

      ttmlDocRef.current = null;
      container.innerHTML = "";
    };
  }, [captionUrl, videoRef]);

  return (
    <div
      ref={subtitlesContainerRef}
      className="imsc-caption-container"
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        zIndex: 2,
      }}
    />
  );
}
