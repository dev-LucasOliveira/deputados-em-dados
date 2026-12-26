// Ícones de traço, 24×24, no mesmo peso dos da barra inferior.
export const TRACOS = {
  lupa: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  fechar: '<path d="M6 6l12 12M18 6L6 18"/>',
  voltar: '<path d="M15 5l-7 7 7 7"/>',
  seguir: '<path d="M9 5l7 7-7 7"/>',
  externo: '<path d="M8 8h8v8M16 8L6 18"/>',
  trivia: '<path d="M21 12a8 8 0 01-8 8H4l2-3.2A8 8 0 1121 12z"/><path d="M10.4 9.6a2.6 2.6 0 114 2.1c-.8.5-1.2.9-1.2 1.6M13.2 15.8h.01"/>',
  painel10: '<rect x="3" y="4" width="7" height="7" rx="1.5"/><rect x="14" y="4" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  duelo: '<path d="M8 7H3l3-3M3 7l3 3M16 17h5l-3-3M21 17l-3 3M12 4v16"/>',
  plenario: '<path d="M3 18a9 9 0 0118 0M7.5 18a4.5 4.5 0 019 0M12 18h.01"/>',
  cegas: '<path d="M4 4l16 16M9.5 5.4A9.6 9.6 0 0112 5c5 0 8.5 4 9.5 7a12 12 0 01-2.6 3.9M6.2 7.2A12 12 0 0 0 2.5 12c1 3 4.5 7 9.5 7 1.6 0 3-.4 4.3-1M10 10a2.8 2.8 0 0 0 4 4"/>',
};

export function icone(nome, tamanho = 20) {
  const s = document.createElement("span");
  s.className = "icone";
  s.setAttribute("aria-hidden", "true");
  s.innerHTML = `<svg width="${tamanho}" height="${tamanho}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${TRACOS[nome]}</svg>`;
  return s;
}
