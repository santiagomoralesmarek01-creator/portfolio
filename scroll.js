// Scroll suave con Lenis, sincronizado con GSAP ScrollTrigger (animaciones.js).
// Sólo con rueda o trackpad: en pantallas táctiles el scroll queda nativo, y con
// "reducir movimiento" no se activa. La bola del riel (main.js), las marcas 01–05 y los
// links internos se mueven a través de window.portfolioScroll.
import { gsap, ScrollTrigger, Lenis } from "./vendor/animacion.min.js";

const raiz = document.documentElement;
const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
const conMouse = matchMedia("(hover: hover) and (pointer: fine)").matches;

let lenis = null;
if (!quieto && conMouse) {
  // Un scroll con algo de peso: avanza un poco menos por movimiento de rueda y frena suave,
  // así la gota (gota.js) y las animaciones se llegan a ver.
  lenis = new Lenis({ lerp: 0.075, wheelMultiplier: 0.8, anchors: false });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);

  // Mientras corre la entrada, la página no se mueve.
  const segunEntrada = () => (raiz.classList.contains("con-intro") ? lenis.stop() : lenis.start());
  segunEntrada();
  new MutationObserver(segunEntrada).observe(raiz, { attributes: true, attributeFilter: ["class"] });
}

// Altura de la barra de arriba: los destinos quedan debajo de ella.
const DESCUENTO = 80;

window.portfolioScroll = {
  activo: Boolean(lenis),
  // Ir a una posición en px. inmediato: sin animación (para arrastrar la bola).
  irA(y, { inmediato = false } = {}) {
    if (lenis) lenis.scrollTo(y, { immediate: inmediato, force: true });
    else scrollTo({ top: y, behavior: inmediato ? "instant" : "smooth" });
  },
};

// Links internos (#proyecto, #contacto, marcas del riel) con el mismo scroll suave.
if (lenis) {
  document.addEventListener("click", (ev) => {
    const a = ev.target.closest('a[href^="#"]');
    if (!a || ev.defaultPrevented || ev.metaKey || ev.ctrlKey) return;
    const id = a.getAttribute("href");
    const destino = id === "#top" ? document.body : document.querySelector(id);
    if (!destino) return;
    ev.preventDefault();
    lenis.scrollTo(destino, { offset: id === "#top" ? 0 : -DESCUENTO, duration: 1.2 });
    history.replaceState(null, "", id);
  });
}
