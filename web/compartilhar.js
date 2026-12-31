// Botão de compartilhar, sempre com retorno visível. Não importa app.js, e nada de DOM fora
// da função: cartao-afinidade.js, que a API lê no servidor, importa este arquivo.

export function botaoCompartilhar({ rotulo = "Compartilhar", titulo, texto, url, classe = "btn-dark btn-sm", rotuloCampo = "Link para compartilhar", nota }) {
  const el = (tag, classeNo = "", conteudo = "") => {
    const no = document.createElement(tag);
    if (classeNo) no.className = classeNo;
    no.textContent = conteudo;
    return no;
  };

  const botao = el("button", classe, rotulo);
  botao.type = "button";
  const aviso = el("span", "cartao-aviso");
  aviso.setAttribute("aria-live", "polite");
  const campo = el("input", "cartao-link");
  campo.readOnly = true;
  campo.value = url;
  campo.setAttribute("aria-label", rotuloCampo);
  campo.hidden = true;

  async function copiar() {
    try {
      await navigator.clipboard.writeText(`${texto} ${url}`);
      campo.hidden = true;
      aviso.textContent = "Link copiado";
    } catch {
      aviso.textContent = "Copie o link";
      campo.hidden = false;
      campo.focus();
      campo.select();
    }
  }

  botao.addEventListener("click", async () => {
    aviso.textContent = "";
    if (!navigator.share) return copiar();
    try {
      await navigator.share({ title: titulo, text: texto, url });
    } catch (e) {
      if (e.name !== "AbortError") await copiar();
    }
  });

  const botoes = el("div", "cartao-botoes");
  botoes.append(botao, aviso);
  const raiz = el("div", "cartao-compartilhar");
  raiz.append(botoes, campo);
  if (nota) raiz.append(el("p", "cartao-suave", nota));
  return raiz;
}
