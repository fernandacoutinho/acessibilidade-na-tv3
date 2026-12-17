
import { useEffect, useRef } from "react";
import imsc from "imsc/dist/imsc.all.min.js";

export default function IMSCRenderer({ captionUrl, captionData, videoRef }) {
  const subtitlesContainerRef = useRef(null);
  const ttmlDocRef = useRef(null);

  useEffect(() => {
    const video = videoRef?.current;
    const container = subtitlesContainerRef.current;

    if (!video || !container) return;

    // Limpa as legendas quando não houver arquivo selecionado.
    if (!captionUrl && !captionData) {
      container.innerHTML = "";
      ttmlDocRef.current = null;
      return;
    }

    let isMounted = true;

    // Renderiza a legenda correspondente ao tempo atual do vídeo.
    const renderCaptions = () => {
      if (!isMounted) return;

      try {
        const currentTime = video.currentTime;

        if (Array.isArray(captionData?.subtitles)) {
          const subtitle = captionData.subtitles.find(
            (item) =>
              Number.isFinite(item.begin) &&
              Number.isFinite(item.end) &&
              currentTime >= item.begin &&
              currentTime <= item.end
          );
          container.replaceChildren();

          if (!subtitle) return;

          const style = captionData.styles?.[subtitle.style] || {};
          const caption = document.createElement("div");
          caption.textContent = subtitle.text || "";
          Object.assign(caption.style, {
            position: "absolute",
            right: "10%",
            bottom: "6%",
            left: "10%",
            padding: "0.35em 0.6em",
            color: style.color || subtitle.color || "#FFFFFF",
            background: "rgba(0, 0, 0, 0.82)",
            fontFamily: style.fontFamily || "sans-serif",
            fontSize: style.fontSize === "70%" ? "min(3vw, 2rem)" : style.fontSize || "1.5rem",
            fontWeight: style.fontWeight || "600",
            lineHeight: style.lineHeight || "1.3",
            letterSpacing: style.letterSpacing || "normal",
            textAlign: style.textAlign || "center",
            whiteSpace: "pre-line",
          });
          container.appendChild(caption);
          return;
        }

        if (!ttmlDocRef.current) return;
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
        if (captionData) {
          ttmlDocRef.current = null;
          renderCaptions();
          return;
        }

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
      container.replaceChildren();
    };
  }, [captionData, captionUrl, videoRef]);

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
