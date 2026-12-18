import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  Captions,
  Check,
  ChevronRight,
  Info,
  Play,
  Volume2,
} from "lucide-react";

import { contents } from "../data/contents";
import IMSCRenderer from "../components/IMSCRenderer";
import CWIRenderer from "../components/CWIRenderer";
import InteractivePlayerCards from "../components/InteractivePlayerCards";
import ProfileMenu from "../components/ProfileMenu";
import { useBackShortcut } from "../hooks/useBackShortcut";
import { useAccessibilityShortcuts } from "../hooks/useAccessibilityShortcuts";
import {
    getPlayerAccessibility,
    getPlayerGenerationRequest,
    requestPlayerGeneration,
} from "../services/playerAccessibility";

const channelImages = {
    Globo: "/canais/globo.png",
    SBT: "/canais/sbt.png",
    "RedeTV!": "/canais/redetv.png",
    "TV Cultura": "/canais/cultura.png",
    "TV Brasil": "/canais/tvbrasil.png",
    Record: "/canais/record.png",
    Band: "/canais/band.png",
    "TV Senado": "/canais/tvsenado.png",
    Aparecida: "/canais/aparecida.png",
    Futura: "/canais/futura.png",
};

const navigationTabs = [
  "Tela inicial",
  "Guia de conteúdos",
  "Programação completa",
];

function legacyResources(content) {
    return {
        cc: {
            state: content?.ccUrl ? "available" : "missing",
            canGenerate: false,
            captionUrl: content?.ccUrl,
        },
        cwi: {
            state: content?.cwiUrl ? "available" : "missing",
            canGenerate: false,
            captionUrl: content?.cwiUrl,
        },
        ad: {
            state: content?.adUrl ? "available" : "missing",
            canGenerate: false,
            legacyUrl: content?.adUrl,
        },
    };
}

function applyPartialCaptionUpdates(currentSegments, updates) {
    const segments = new Map(currentSegments.map((segment) => [segment.id, segment]));
    for (const update of updates) {
        if (update.type === "segment") {
            segments.set(update.segment.id, {
                ...update.segment,
                style: "sdhStyle",
                region: "bottomCenter",
                color: "#FFFFFF",
            });
        } else if (update.type === "invalidate") {
            for (const [id, segment] of segments) {
                if (segment.end > update.begin && segment.begin < update.end) {
                    segments.delete(id);
                }
            }
        }
    }
    return [...segments.values()].sort(
        (left, right) => left.begin - right.begin || left.end - right.end
    );
}

function createPartialCaptionData(subtitles) {
    return {
        metadata: { title: "Legendas parciais Whisper", language: "pt-BR" },
        styles: {
            sdhStyle: {
                id: "sdhStyle",
                fontFamily: "Noto Sans, sansSerif",
                color: "#FFFFFF",
                fontWeight: "medium",
                fontSize: "70%",
                textAlign: "center",
                lineHeight: "130%",
                letterSpacing: "0.05c",
            },
        },
        regions: {
            bottomCenter: {
                id: "bottomCenter",
                origin: "10% 70%",
                extent: "80% 25%",
                displayAlign: "after",
                textAlign: "center",
            },
        },
        subtitles,
    };
}

export default function ContentPage() {
    const navigate = useNavigate();
    const location = useLocation();
    const { contentId } = useParams();
    const pageRef = useRef(null);
    const playerWrapperRef = useRef(null);
    const videoRef = useRef(null);
    const audioDescriptionRef = useRef(null);
    const generationDialogRef = useRef(null);
    const generationConfirmButtonRef = useRef(null);
    const generationDialogTriggerRef = useRef(null);
    const accessibilityActivationSequenceRef = useRef(0);
    const partialCcRef = useRef({ requestId: null, version: 0, subtitles: [] });
    const ccPlaybackRef = useRef({
        requestId: null,
        phase: "idle",
        resumePosition: 0,
        resumeAfterFailure: false,
    });

    const [notice, setNotice] = useState("");
    const [showAdditionalInfo, setShowAdditionalInfo] = useState(false);
    const [captionMode, setCaptionMode] = useState(null);
    const [showCaptionMenu, setShowCaptionMenu] = useState(false);
    const [resourceSnapshot, setResourceSnapshot] = useState({
        contentId: null,
        resources: null,
    });
    const [generationRequest, setGenerationRequest] = useState(null);
    const [generationConfirmation, setGenerationConfirmation] = useState(null);
    const [startingResource, setStartingResource] = useState(null);
    const [restartNotice, setRestartNotice] = useState(false);
    const [audioDescriptionState, setAudioDescriptionState] = useState({
        contentId,
        enabled: false,
    });
    const [accessibilityActivation, setAccessibilityActivation] = useState(null);
    const [playerReadyContentId, setPlayerReadyContentId] = useState(null);
    const content = contents.find((item) => item.id === contentId);

    const enterFullscreen = useCallback(async (preferredElement = null) => {
        const activeFullscreenElement =
            document.fullscreenElement || document.webkitFullscreenElement;
        if (activeFullscreenElement) return;

        const candidates = [
            preferredElement,
            playerWrapperRef.current,
        ].filter(Boolean);

        try {
            for (const element of candidates) {
                const requestFullscreen =
                    element.requestFullscreen ||
                    element.webkitRequestFullscreen ||
                    element.msRequestFullscreen;
                if (!requestFullscreen) continue;
                try {
                    await requestFullscreen.call(element);
                    return;
                } catch {
                    // Try the next supported element.
                }
            }
        } catch {
            // Browsers may block fullscreen requests without a recent user gesture.
        }
    }, []);

    useEffect(() => {
        if (!content?.videoUrl) return undefined;
        let cancelled = false;
        const timer = window.setTimeout(() => {
            if (!cancelled) void enterFullscreen(playerWrapperRef.current);
        }, 4000);
        return () => {
            cancelled = true;
            window.clearTimeout(timer);
        };
    }, [contentId, content?.videoUrl, enterFullscreen]);

    useEffect(() => {
        function applyFullscreenLayout() {
            const wrapper = playerWrapperRef.current;
            const video = videoRef.current;
            const isFullscreen =
                document.fullscreenElement === wrapper ||
                document.webkitFullscreenElement === wrapper;

            if (!wrapper) return;

            if (isFullscreen) {
                wrapper.style.setProperty("position", "fixed", "important");
                wrapper.style.setProperty("inset", "0", "important");
                wrapper.style.setProperty("width", "100vw", "important");
                wrapper.style.setProperty("height", "100vh", "important");
                wrapper.style.setProperty("max-width", "none", "important");
                wrapper.style.setProperty("aspect-ratio", "auto", "important");
                wrapper.style.setProperty("border-radius", "0", "important");
                wrapper.style.setProperty("background", "#000", "important");

                if (video) {
                    video.style.setProperty("position", "absolute", "important");
                    video.style.setProperty("inset", "0", "important");
                    video.style.setProperty("width", "100%", "important");
                    video.style.setProperty("height", "100%", "important");
                    video.style.setProperty("object-fit", "cover", "important");
                    video.style.setProperty("z-index", "0", "important");
                }
            } else {
                wrapper.style.setProperty("position", "relative");
                wrapper.style.removeProperty("inset");
                wrapper.style.setProperty("width", "100%");
                wrapper.style.removeProperty("height");
                wrapper.style.removeProperty("max-width");
                wrapper.style.setProperty("aspect-ratio", "16 / 9");
                wrapper.style.setProperty("border-radius", "17px");
                wrapper.style.setProperty("background", "#000");

                if (video) {
                    video.style.removeProperty("position");
                    video.style.removeProperty("inset");
                    video.style.removeProperty("z-index");
                    video.style.setProperty("width", "100%");
                    video.style.setProperty("height", "100%");
                    video.style.setProperty("object-fit", "contain");
                }
            }
        }

        document.addEventListener("fullscreenchange", applyFullscreenLayout);
        document.addEventListener("webkitfullscreenchange", applyFullscreenLayout);
        applyFullscreenLayout();
        return () => {
            document.removeEventListener("fullscreenchange", applyFullscreenLayout);
            document.removeEventListener("webkitfullscreenchange", applyFullscreenLayout);
        };
    }, [contentId]);

    const resources = useMemo(
        () =>
            resourceSnapshot.contentId === contentId && resourceSnapshot.resources
                ? resourceSnapshot.resources
                : legacyResources(content),
        [content, contentId, resourceSnapshot]
    );
    const audioDescriptionEnabled =
        audioDescriptionState.contentId === contentId &&
        audioDescriptionState.enabled;
    const activeAccessibilityResource = audioDescriptionEnabled
        ? "ad"
        : captionMode;

    const recordAccessibilityActivation = useCallback((resource) => {
        accessibilityActivationSequenceRef.current += 1;
        setAccessibilityActivation({
            id: accessibilityActivationSequenceRef.current,
            resource,
        });
    }, []);

    const toggleAudioDescription = useCallback(() => {
        const activating = !audioDescriptionEnabled;
        setAudioDescriptionState({
            contentId,
            enabled: activating,
        });
        if (activating) recordAccessibilityActivation("ad");
    }, [audioDescriptionEnabled, contentId, recordAccessibilityActivation]);

    const previousTab = location.state?.fromTab || "Guia de conteúdos";

    useEffect(() => {
        setResourceSnapshot({ contentId, resources: null });
        setGenerationRequest(null);
        setGenerationConfirmation(null);
        setStartingResource(null);
        setCaptionMode(null);
        setShowCaptionMenu(false);
        setAudioDescriptionState({ contentId, enabled: false });
        setAccessibilityActivation(null);
        setPlayerReadyContentId(null);
        partialCcRef.current = { requestId: null, version: 0, subtitles: [] };
        ccPlaybackRef.current = {
            requestId: null,
            phase: "idle",
            resumePosition: 0,
            resumeAfterFailure: false,
        };
    }, [contentId]);

    useEffect(() => {
        if (!content?.videoUrl) {
            setResourceSnapshot({
                contentId,
                resources: legacyResources(content),
            });
            setCaptionMode(content?.ccUrl ? "cc" : null);
            setPlayerReadyContentId(contentId);
            return undefined;
        }

        const controller = new AbortController();
        getPlayerAccessibility(contentId, controller.signal)
            .then((snapshot) => {
                if (controller.signal.aborted) return;
                setResourceSnapshot({
                    contentId,
                    resources: snapshot.resources,
                });
                setCaptionMode(snapshot.resources.cc.state === "available" ? "cc" : null);
                const activeRequest = ["cc", "ad"]
                    .map((resource) => ({
                        resource,
                        value: snapshot.resources[resource],
                    }))
                    .find((item) => item.value.state === "generating" && item.value.requestId);
                if (activeRequest?.resource === "cc") {
                    const video = videoRef.current;
                    video?.pause();
                    partialCcRef.current = {
                        requestId: activeRequest.value.requestId,
                        version: 0,
                        subtitles: [],
                    };
                    ccPlaybackRef.current = {
                        requestId: activeRequest.value.requestId,
                        phase: "waiting",
                        resumePosition: 0,
                        resumeAfterFailure: false,
                    };
                }
                setGenerationRequest(
                    activeRequest
                        ? { id: activeRequest.value.requestId, resource: activeRequest.resource }
                        : null
                );
                setPlayerReadyContentId(contentId);
            })
            .catch((error) => {
                if (controller.signal.aborted) return;
                setResourceSnapshot({
                    contentId,
                    resources: legacyResources(content),
                });
                setCaptionMode(content?.ccUrl ? "cc" : null);
                setNotice(`Não foi possível consultar os recursos do player: ${error.message}`);
                setPlayerReadyContentId(contentId);
            });

        return () => controller.abort();
    }, [content, contentId, content?.ccUrl, content?.videoUrl]);

    useEffect(() => {
        const video = videoRef.current;
        if (
            !video ||
            !content?.videoUrl ||
            playerReadyContentId !== contentId ||
            ccPlaybackRef.current.phase === "waiting"
        ) return;

        video.volume = 0.1;
        video.play().catch(() => {
            setNotice("Não foi possível iniciar a reprodução automática.");
        });
    }, [contentId, content?.videoUrl, playerReadyContentId]);

    const goBackToCatalog = useCallback(() => {
        navigate("/tv3", {
        state: { activeTab: previousTab },
        });
    }, [navigate, previousTab]);

    useBackShortcut(goBackToCatalog);

    const openGenerationConfirmation = useCallback((resource) => {
        const activeElement = document.activeElement;
        const menuTrigger = activeElement
            ?.closest?.(".caption-menu-container")
            ?.querySelector(".caption-menu-trigger");
        generationDialogTriggerRef.current = menuTrigger || activeElement;
        setShowCaptionMenu(false);
        setGenerationConfirmation(resource);
    }, []);

    const closeGenerationConfirmation = useCallback(() => {
        setGenerationConfirmation(null);
    }, []);

    useEffect(() => {
        if (!generationConfirmation) {
            const trigger = generationDialogTriggerRef.current;
            if (trigger?.isConnected && typeof trigger.focus === "function") {
                trigger.focus();
            }
            generationDialogTriggerRef.current = null;
            return undefined;
        }

        generationConfirmButtonRef.current?.focus();
        return undefined;
    }, [generationConfirmation]);

    const startGeneration = useCallback(async (resource) => {
        if (
            !content?.videoUrl ||
            startingResource ||
            (generationRequest && generationRequest.status !== "failed")
        ) return;

        setStartingResource(resource);
        try {
            const result = await requestPlayerGeneration(contentId, resource);
            if (result.alreadyAvailable) {
                const snapshot = await getPlayerAccessibility(contentId);
                setResourceSnapshot({ contentId, resources: snapshot.resources });
                if (resource === "cc") {
                    setCaptionMode("cc");
                    recordAccessibilityActivation("cc");
                }
                if (resource === "ad") {
                    setAudioDescriptionState({ contentId, enabled: true });
                    recordAccessibilityActivation("ad");
                }
                return;
            }

            const video = videoRef.current;
            if (resource === "cc") {
                partialCcRef.current = {
                    requestId: result.request.id,
                    version: 0,
                    subtitles: [],
                };
                ccPlaybackRef.current = {
                    requestId: result.request.id,
                    phase: "waiting",
                    resumePosition: video && Number.isFinite(video.currentTime) ? video.currentTime : 0,
                    resumeAfterFailure: Boolean(video && !video.paused),
                };
                video?.pause();
            } else if (video && Number.isFinite(video.currentTime)) {
                video.currentTime = Math.max(0, video.currentTime - 3);
            }

            setResourceSnapshot((current) => ({
                contentId,
                resources: {
                    ...(current.contentId === contentId && current.resources
                        ? current.resources
                        : legacyResources(content)),
                    [resource]: {
                        state: "generating",
                        canGenerate: true,
                        requestId: result.request.id,
                        progressPercent: result.request.progressPercent,
                        statusMessage: result.request.statusMessage,
                    },
                },
            }));
            setGenerationRequest({ id: result.request.id, resource, status: "processing" });
        } catch (error) {
            setResourceSnapshot((current) => ({
                contentId,
                resources: {
                    ...(current.contentId === contentId && current.resources
                        ? current.resources
                        : legacyResources(content)),
                    [resource]: {
                        state: "failed",
                        canGenerate: true,
                        statusMessage: error.message,
                    },
                },
            }));
            setNotice(`Não foi possível solicitar a geração: ${error.message}`);
        } finally {
            setStartingResource(null);
        }
    }, [content, contentId, generationRequest, recordAccessibilityActivation, startingResource]);

    useEffect(() => {
        if (!generationRequest?.id) return undefined;

        let cancelled = false;
        let timer;
        let consecutiveErrors = 0;

        function stopCcPlaybackAfterFailure() {
            const playback = ccPlaybackRef.current;
            if (generationRequest.resource !== "cc" || playback.requestId !== generationRequest.id) return;

            const video = videoRef.current;
            if (playback.phase === "waiting") {
                if (video) {
                    video.currentTime = playback.resumePosition;
                    if (playback.resumeAfterFailure) {
                        video.play().catch(() => {
                            setNotice("Não foi possível retomar a reprodução após a falha da geração.");
                        });
                    }
                }
            } else {
                video?.pause();
            }
            playback.phase = "idle";
        }

        function synchronizeCcPlayback(request) {
            const playback = ccPlaybackRef.current;
            if (request.resource !== "cc" || playback.requestId !== request.id) return;

            const video = videoRef.current;
            if (!video) return;

            const safeToStart = request.status === "completed" || request.safeToStart === true;
            const safeToContinue = request.status === "completed" || request.safeToContinue === true;
            if (playback.phase === "waiting" && safeToStart) {
                video.pause();
                video.currentTime = 0;
                playback.phase = "playing";
                setRestartNotice(true);
                setCaptionMode("cc");
                recordAccessibilityActivation("cc");
                window.requestAnimationFrame(() => {
                    if (!cancelled) {
                        video.play().catch(() => {
                            setNotice("Não foi possível iniciar a reprodução com legendas.");
                        });
                    }
                });
            } else if (playback.phase === "playing" && !safeToContinue) {
                video.pause();
                playback.phase = "safety-paused";
            } else if (playback.phase === "safety-paused" && safeToStart) {
                playback.phase = "playing";
                video.play().catch(() => {
                    setNotice("Não foi possível retomar a reprodução com legendas.");
                });
            }
        }

        async function pollRequest() {
            try {
                const video = videoRef.current;
                const playback = ccPlaybackRef.current;
                const currentTime =
                    generationRequest.resource === "cc" &&
                    playback.requestId === generationRequest.id &&
                    playback.phase === "waiting"
                        ? 0
                        : video?.currentTime || 0;
                if (partialCcRef.current.requestId !== generationRequest.id) {
                    partialCcRef.current = {
                        requestId: generationRequest.id,
                        version: 0,
                        subtitles: [],
                    };
                }
                const { request } = await getPlayerGenerationRequest(
                    generationRequest.id,
                    currentTime,
                    partialCcRef.current.version
                );
                if (cancelled) return;
                consecutiveErrors = 0;

                let partialCaptionData;
                if (request.resource === "cc") {
                    const partialState = partialCcRef.current;
                    partialState.subtitles = applyPartialCaptionUpdates(
                        partialState.subtitles,
                        request.partialUpdates || []
                    );
                    partialState.version = Math.max(
                        partialState.version,
                        request.partialVersion || 0
                    );
                    if (partialState.subtitles.length > 0) {
                        partialCaptionData = createPartialCaptionData(partialState.subtitles);
                    }
                    synchronizeCcPlayback(request);
                }

                if (request.status === "completed") {
                    const snapshot = await getPlayerAccessibility(contentId);
                    if (cancelled) return;
                    setResourceSnapshot({ contentId, resources: snapshot.resources });
                    if (
                        generationRequest.resource === "cc" &&
                        snapshot.resources.cc.state === "available" &&
                        ccPlaybackRef.current.phase !== "playing"
                    ) {
                        setCaptionMode("cc");
                        recordAccessibilityActivation("cc");
                    }
                    if (generationRequest.resource === "ad" && snapshot.resources.ad.state === "available") {
                        setAudioDescriptionState({ contentId, enabled: true });
                        recordAccessibilityActivation("ad");
                    }
                    setGenerationRequest(null);
                    return;
                }

                if (request.status === "failed") {
                    setResourceSnapshot((current) => ({
                        contentId,
                        resources: {
                            ...(current.contentId === contentId && current.resources
                                ? current.resources
                                : legacyResources(content)),
                            [generationRequest.resource]: {
                                    ...(current.contentId === contentId && current.resources
                                        ? current.resources[generationRequest.resource]
                                        : {}),
                                state: "failed",
                                canGenerate: true,
                                requestId: request.id,
                                statusMessage: request.error || request.statusMessage,
                            },
                        },
                    }));
                    setNotice(request.error || request.statusMessage || "A geração falhou. Você pode tentar novamente.");
                    stopCcPlaybackAfterFailure();
                    setGenerationRequest(null);
                    return;
                }

                setResourceSnapshot((current) => ({
                    contentId,
                    resources: {
                        ...(current.contentId === contentId && current.resources
                            ? current.resources
                            : legacyResources(content)),
                        [generationRequest.resource]: {
                            state: "generating",
                            canGenerate: true,
                            requestId: request.id,
                            progressPercent: request.progressPercent,
                            statusMessage: request.statusMessage,
                            ...(request.resource === "cc"
                                ? { partialCaptionData: partialCaptionData || null }
                                : {}),
                        },
                    },
                }));
            } catch (error) {
                if (cancelled) return;
                consecutiveErrors += 1;
                if (consecutiveErrors >= 4) {
                    setNotice(`Não foi possível acompanhar a geração: ${error.message}`);
                    setResourceSnapshot((current) => ({
                        contentId,
                        resources: {
                            ...(current.contentId === contentId && current.resources
                                ? current.resources
                                : legacyResources(content)),
                            [generationRequest.resource]: {
                                    ...(current.contentId === contentId && current.resources
                                        ? current.resources[generationRequest.resource]
                                        : {}),
                                state: "failed",
                                canGenerate: true,
                                statusMessage: error.message,
                            },
                        },
                    }));
                    stopCcPlaybackAfterFailure();
                    setGenerationRequest(null);
                    return;
                }
            }
            timer = window.setTimeout(pollRequest, 1200);
        }

        pollRequest();
        return () => {
            cancelled = true;
            window.clearTimeout(timer);
        };
    }, [content, contentId, generationRequest, recordAccessibilityActivation]);

    useEffect(() => {
            if (!restartNotice) return undefined;
            const timer = window.setTimeout(() => setRestartNotice(false), 5000);
            return () => window.clearTimeout(timer);
    }, [restartNotice]);

    const handleAccessibilityShortcut = useCallback((feature) => {
        if (feature === "cc") {
            if (resources.cc.state === "available") {
                const activating = captionMode !== "cc";
                setCaptionMode(activating ? "cc" : null);
                if (activating) recordAccessibilityActivation("cc");
            } else if (resources.cc.canGenerate) {
                openGenerationConfirmation("cc");
            } else setNotice("Este conteúdo não possui legenda convencional (CC) disponível.");
            return;
        }

        if (feature === "cwi") {
            if (resources.cwi.state !== "available") {
                setNotice("Este conteúdo não possui legenda com intenção (CWI).");
                return;
            }
            const activating = captionMode !== "cwi";
            setCaptionMode(activating ? "cwi" : null);
            if (activating) recordAccessibilityActivation("cwi");
            return;
        }

        if (resources.ad.state === "available") {
            toggleAudioDescription();
        } else if (resources.ad.canGenerate) {
            openGenerationConfirmation("ad");
        } else {
            setNotice("Este conteúdo não possui audiodescrição (AD) disponível.");
        }
    }, [captionMode, openGenerationConfirmation, recordAccessibilityActivation, resources, toggleAudioDescription]);

    useAccessibilityShortcuts(
        handleAccessibilityShortcut,
        Boolean(content)
    );

    useEffect(() => {
        const video = videoRef.current;
        const audio = audioDescriptionRef.current;
        const adResource = resources.ad;
        const segments = adResource.segments || [];
        const legacyUrl = adResource.legacyUrl;

        if (!video || !audio || adResource.state !== "available" || !audioDescriptionEnabled) {
            audio?.pause();
            return;
        }

        let activeSegment = null;
        let playbackFailed = false;

        function synchronizeAudio() {
            if (!Number.isFinite(video.currentTime) || video.paused || video.ended) {
                audio.pause();
                return;
            }

            const segment = legacyUrl
                ? { id: "legacy", begin: 0, end: Number.POSITIVE_INFINITY, audioUrl: legacyUrl }
                : segments.find((item) => video.currentTime >= item.begin && video.currentTime < item.end);

            if (!segment) {
                if (activeSegment) {
                    activeSegment = null;
                    audio.pause();
                    audio.removeAttribute("src");
                    audio.load();
                }
                return;
            }

            if (!activeSegment || activeSegment.id !== segment.id || audio.src !== new URL(segment.audioUrl, window.location.href).href) {
                activeSegment = segment;
                playbackFailed = false;
                audio.pause();
                audio.src = segment.audioUrl;
                audio.load();
            }

            if (audio.readyState < 1 || playbackFailed) return;

            const targetTime = Math.max(0, video.currentTime - segment.begin);
            if (Math.abs(audio.currentTime - targetTime) > 0.3) {
                audio.currentTime = Math.min(targetTime, Number.isFinite(audio.duration) ? audio.duration : targetTime);
            }
            if (audio.paused) audio.play().catch(() => {
                playbackFailed = true;
                setNotice("Não foi possível iniciar a audiodescrição.");
                setAudioDescriptionState((current) =>
                    current.contentId === contentId
                        ? { ...current, enabled: false }
                        : current
                );
            });
        }

        function pauseAudioDescription() {
            audio.pause();
        }

        function handleAudioError() {
            playbackFailed = true;
            setNotice("Não foi possível carregar um segmento da audiodescrição.");
            setAudioDescriptionState((current) =>
                current.contentId === contentId
                    ? { ...current, enabled: false }
                    : current
            );
        }

        video.addEventListener("play", synchronizeAudio);
        video.addEventListener("pause", pauseAudioDescription);
        video.addEventListener("ended", pauseAudioDescription);
        video.addEventListener("seeking", synchronizeAudio);
        video.addEventListener("seeked", synchronizeAudio);
        video.addEventListener("timeupdate", synchronizeAudio);
        audio.addEventListener("loadedmetadata", synchronizeAudio);
        audio.addEventListener("error", handleAudioError);

        if (!video.paused) {
            synchronizeAudio();
        }

        return () => {
            video.removeEventListener("play", synchronizeAudio);
            video.removeEventListener("pause", pauseAudioDescription);
            video.removeEventListener("ended", pauseAudioDescription);
            video.removeEventListener("seeking", synchronizeAudio);
            video.removeEventListener("seeked", synchronizeAudio);
            video.removeEventListener("timeupdate", synchronizeAudio);
            audio.removeEventListener("loadedmetadata", synchronizeAudio);
            audio.removeEventListener("error", handleAudioError);
            audio.pause();
        };
    }, [audioDescriptionEnabled, contentId, resources.ad]);

    function selectCaptionMode(mode) {
        const activating = captionMode !== mode;
        setCaptionMode(activating ? mode : null);
        if (activating) recordAccessibilityActivation(mode);
        setShowCaptionMenu(false);
    }

    function confirmGeneration() {
        const resource = generationConfirmation;
        if (!resource) return;

        setGenerationConfirmation(null);
        void startGeneration(resource);
    }

    function handleGenerationDialogKeyDown(event) {
        if (event.key === "Escape") {
            event.preventDefault();
            closeGenerationConfirmation();
            return;
        }

        if (event.key !== "Tab") return;
        const buttons = generationDialogRef.current?.querySelectorAll("button:not(:disabled)");
        if (!buttons?.length) return;

        const firstButton = buttons[0];
        const lastButton = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === firstButton) {
            event.preventDefault();
            lastButton.focus();
        } else if (!event.shiftKey && document.activeElement === lastButton) {
            event.preventDefault();
            firstButton.focus();
        }
    }

    function openTab(tab) {
        navigate("/tv3", {
        state: { activeTab: tab },
        });
    }

    function playFromStart() {
        if (!videoRef.current) return;
        if (
            ccPlaybackRef.current.phase === "waiting" ||
            ccPlaybackRef.current.phase === "safety-paused"
        ) {
            setNotice("A reprodução está pausada para manter a sincronização das legendas.");
            return;
        }

        videoRef.current.currentTime = 0;

        videoRef.current.play().catch(() => {
            setNotice("Não foi possível iniciar a reprodução do vídeo.");
        });
    }

    const ccResource = resources.cc || { state: "missing", canGenerate: false };
    const cwiResource = resources.cwi || { state: "missing", canGenerate: false };
    const adResource = resources.ad || { state: "missing", canGenerate: false };
    const ccAvailable = ccResource.state === "available";
    const cwiAvailable = cwiResource.state === "available";
    const adAvailable = adResource.state === "available";
    const ccCaptionData =
        ccResource.captionData && Object.keys(ccResource.captionData).length > 0
            ? ccResource.captionData
            : ccResource.partialCaptionData?.subtitles?.length
                ? ccResource.partialCaptionData
                : undefined;
    const ccRenderable = ccAvailable || Boolean(ccCaptionData);

    if (!content) {
        return (
        <main ref={pageRef} className="tv3-screen content-page">
            <section className="content-not-found">
            <h1>Conteúdo não encontrado</h1>
            <p>Não foi possível localizar o conteúdo selecionado.</p>
            </section>
        </main>
        );
    }

    return (
        <main className="tv3-screen content-page">
        <header className="tv3-header content-page-header">
            <div className="content-channel-brand">
            <span className="content-channel-logo">
              {channelImages[content.channel || "Globo"] ? (
                <img
                  src={channelImages[content.channel || "Globo"]}
                  alt=""
                />
              ) : (
                (content.channel || "G").charAt(0)
              )}
            </span>
            <span>{content.channel || "Globo"}</span>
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
            <ProfileMenu />
            </div>
        </header>

        <section className="content-detail-layout">
            <div className="content-player-column">
            <div
            ref={playerWrapperRef}
            className="content-video-wrapper"
            onClick={() => {
                if (!document.fullscreenElement && !document.webkitFullscreenElement) {
                    void enterFullscreen(playerWrapperRef.current);
                }
            }}
            style={{
                position: "relative",
                width: "100%",
                aspectRatio: "16 / 9",
                overflow: "hidden",
                background: "#000",
                borderRadius: "17px",
            }}
            >
            
            {content.videoUrl ? (
            <>
                <video
                ref={videoRef}
                className="content-video"
                muted
                preload="metadata"
                playsInline
                aria-label={`Vídeo de ${content.title}`}
                style={{
                    width: "100%",
                    height: "100%",
                    display: "block",
                    objectFit: "contain",
                }}
                >
                <source src={content.videoUrl} type="video/mp4" />

                Seu navegador não suporta a reprodução de vídeos.
                </video>

                {captionMode === "cc" && ccRenderable && (
                <IMSCRenderer
                    captionUrl={ccResource.captionUrl}
                    captionData={ccCaptionData}
                    videoRef={videoRef}
                />
                )}

                {captionMode === "cwi" && cwiAvailable && (
                <CWIRenderer
                    captionUrl={cwiResource.captionUrl}
                    captionData={cwiResource.captionData}
                    videoRef={videoRef}
                />
                )}
                <InteractivePlayerCards
                    key={contentId}
                    contentId={contentId}
                    videoRef={videoRef}
                    activeResource={activeAccessibilityResource}
                    activation={accessibilityActivation}
                    onExplore={() => navigate("/tv3")}
                />
            </>
            ) : (
            <div
                className="content-video-unavailable"
                style={{
                width: "100%",
                height: "100%",
                minHeight: "300px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: "30px",
                color: "white",
                background: "#111",
                textAlign: "center",
                }}
            >
                <p>
                O vídeo deste conteúdo ainda não está disponível.
                </p>
            </div>
            )}

            <audio ref={audioDescriptionRef} preload="auto" />

            <div className="caption-menu-container">
                {showCaptionMenu && (
                    <div className="caption-menu">
                    <h3>Acessibilidade</h3>

                    <button
                        type="button"
                        disabled={
                            (ccResource.state !== "available" && !ccResource.canGenerate) ||
                            ccResource.state === "generating" ||
                            startingResource === "cc"
                        }
                        className={
                        ccCaptionData && captionMode === "cc" ? "caption-option selected" : "caption-option"
                        }
                        aria-pressed={Boolean(ccCaptionData) && captionMode === "cc"}
                        onClick={() =>
                            ccAvailable
                                ? selectCaptionMode("cc")
                                : openGenerationConfirmation("cc")
                        }
                    >
                        <span>
                            {ccResource.state === "available"
                                ? "Português [CC]"
                                : ccResource.state === "generating"
                                    ? "Gerando [CC]..."
                                    : startingResource === "cc"
                                        ? "Solicitando [CC]..."
                                        : ccResource.state === "failed"
                                            ? "Tentar novamente [CC]"
                                            : ccResource.canGenerate
                                                ? "Gerar português [CC]"
                                                : "Português [CC] indisponível"}
                            {ccResource.state === "generating" && ccResource.progressPercent > 0 && (
                                <small className="caption-option-status">{ccResource.progressPercent}%</small>
                            )}
                        </span>
                        {ccAvailable && captionMode === "cc" && <Check size={17} />}
                    </button>

                    <button
                        type="button"
                        disabled={!cwiAvailable}
                        className={
                        cwiAvailable && captionMode === "cwi" ? "caption-option selected" : "caption-option"
                        }
                        aria-pressed={cwiAvailable && captionMode === "cwi"}
                        onClick={() => selectCaptionMode("cwi")}
                    >
                        <span>{cwiAvailable ? "Português [CWI]" : "Português [CWI] indisponível"}</span>
                        {cwiAvailable && captionMode === "cwi" && <Check size={17} />}
                    </button>

                    <button
                        type="button"
                        disabled={
                            (adResource.state !== "available" && !adResource.canGenerate) ||
                            adResource.state === "generating" ||
                            startingResource === "ad"
                        }
                        className={
                            adAvailable && audioDescriptionEnabled
                                ? "caption-option selected"
                                : "caption-option"
                        }
                        aria-pressed={adAvailable && audioDescriptionEnabled}
                        onClick={() => {
                            if (adAvailable) {
                                toggleAudioDescription();
                            } else {
                                openGenerationConfirmation("ad");
                            }
                        }}
                    >
                        <span>
                            {adResource.state === "available"
                                ? "Audiodescrição [AD]"
                                : adResource.state === "generating"
                                    ? "Gerando [AD]..."
                                    : startingResource === "ad"
                                        ? "Solicitando [AD]..."
                                        : adResource.state === "failed"
                                            ? "Tentar novamente [AD]"
                                            : adResource.canGenerate
                                                ? "Gerar audiodescrição [AD]"
                                                : "Audiodescrição [AD] indisponível"}
                            {adResource.state === "generating" && adResource.progressPercent > 0 && (
                                <small className="caption-option-status">{adResource.progressPercent}%</small>
                            )}
                        </span>
                        {adAvailable && audioDescriptionEnabled && <Check size={17} />}
                    </button>
                    </div>
                )}

                <button
                    type="button"
                    className="caption-menu-trigger"
                    onClick={() => setShowCaptionMenu((current) => !current)}
                    aria-label="Configurações de acessibilidade"
                    aria-expanded={showCaptionMenu}
                >
                    <Captions size={24} />
                </button>
                </div>
            </div>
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

        {playerWrapperRef.current &&
        createPortal(
        <>
        {!restartNotice &&
            (generationRequest?.resource || startingResource) &&
            ((generationRequest?.resource || startingResource) === "ad"
                ? adResource.state !== "available" && adResource.state !== "failed"
                : ccResource.state !== "available" && ccResource.state !== "failed") && (
            <div className="generation-status-card" role="status" aria-live="polite">
                <span className="generation-spinner" aria-hidden="true" />
                <div>
                    <strong>
                        {(generationRequest?.resource || startingResource) === "ad"
                            ? "Gerando audiodescrição"
                            : "Gerando legendas"}
                    </strong>
                    <span>
                        {(generationRequest?.resource || startingResource) === "ad"
                            ? "Aguarde um pouco enquanto a audiodescrição é preparada."
                            : "Aguarde um pouco e o vídeo será reiniciado."}
                        {(ccResource.state === "generating" && ccResource.progressPercent > 0
                            ? ` ${ccResource.progressPercent}%`
                            : adResource.state === "generating" && adResource.progressPercent > 0
                                ? ` ${adResource.progressPercent}%`
                                : "")}
                    </span>
                </div>
            </div>
        )}

        {restartNotice && (
            <div className="generation-restart-card" role="status" aria-live="polite">
                <strong>Vídeo voltou ao início</strong>
                <span>As legendas geradas já estão disponíveis.</span>
            </div>
        )}

        {generationConfirmation && (
            <div
                className="generation-dialog-backdrop"
                onMouseDown={(event) => {
                    if (event.target === event.currentTarget) {
                        closeGenerationConfirmation();
                    }
                }}
            >
                <section
                    ref={generationDialogRef}
                    className="generation-dialog"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="generation-dialog-title"
                    aria-describedby="generation-dialog-description generation-dialog-note"
                    onKeyDown={handleGenerationDialogKeyDown}
                >
                    <p className="generation-dialog-title" id="generation-dialog-title">
                        Este conteúdo não possui{" "}
                        {generationConfirmation === "ad" ? "audiodescrição" : "legenda convencional"}.
                    </p>
                    <p className="generation-dialog-question" id="generation-dialog-description">
                        Gostaria de gerar{" "}
                        {generationConfirmation === "ad" ? "uma audiodescrição" : "legendas"}{" "}
                        automaticamente?
                    </p>

                    <div className="generation-dialog-actions">
                        <button
                            ref={generationConfirmButtonRef}
                            type="button"
                            className="generation-dialog-confirm"
                            onClick={confirmGeneration}
                        >
                            Gerar {generationConfirmation === "ad" ? "audiodescrição" : "legendas"}
                        </button>
                        <button
                            type="button"
                            className="generation-dialog-cancel"
                            onClick={closeGenerationConfirmation}
                        >
                            Cancelar
                        </button>
                    </div>

                    <p className="generation-dialog-note" id="generation-dialog-note">
                        {generationConfirmation === "cc"
                            ? "O vídeo aguardará em segundo plano até haver legendas suficientes e então começará do início com CC."
                            : "O vídeo continuará em reprodução e retrocederá alguns segundos para dar tempo ao processamento."}
                    </p>

                    <div className="generation-dialog-warning">
                        <Info size={15} aria-hidden="true" />
                        <span>
                            Aviso: {generationConfirmation === "ad" ? "a audiodescrição" : "a legenda"} gerada
                            automaticamente pode conter erros.
                        </span>
                        {generationConfirmation === "ad" && (
                            <Volume2 size={17} aria-hidden="true" />
                        )}
                    </div>
                </section>
            </div>
        )}

        {notice && (
            <div className="notice" role="status">
            <span>{notice}</span>

            <button onClick={() => setNotice("")}>
                Fechar
            </button>
            </div>
        )}
        </>,
        playerWrapperRef.current
        )}
        </main>
    );
}
