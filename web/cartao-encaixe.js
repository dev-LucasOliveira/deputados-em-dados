// Encaixe da foto do destaque no cartão de "O que você pensa". Sem nada do navegador, para o teste usar.
export const ZONA_DO_ROSTO = { x0: 700, y0: 110, x1: 1056, y1: 590 };
export const INICIO_DA_FOTO = 460;

/** Onde desenhar a foto para a caixa do rosto caber na zona: {x, y, escala}. Sem caixa, vale o miolo da foto. */
export function encaixeDaFoto(largura, altura, rosto) {
  const [x0, y0, x1, y1] = rosto ?? [largura * 0.3, altura * 0.12, largura * 0.7, altura * 0.72];
  const z = ZONA_DO_ROSTO;
  const escala = Math.min(720 / Math.max(largura, altura), (z.x1 - z.x0) / (x1 - x0), (z.y1 - z.y0) / (y1 - y0));
  return {
    escala,
    x: (z.x0 + z.x1) / 2 - ((x0 + x1) / 2) * escala,
    y: (z.y0 + z.y1) / 2 - ((y0 + y1) / 2) * escala,
  };
}

