# Meio Sugado — Análise de Vídeo

Site instalável que avalia um vídeo gravado de meio sugado, repetição por repetição, pelo item 10.11.2 do Edital nº 1/2026 da PMMA.
Sem login e sem servidor: a IA roda no aparelho, o vídeo não é enviado e só os resultados ficam no histórico local. Ajuda no treino; a contagem que vale é a da banca.

## Publicar
Arquivos prontos, sem etapa de build. Qualquer hospedagem com HTTPS serve, como o GitHub Pages.
Ao publicar uma mudança, aumente `VERSION` em `sw.js`.

## Arquivos
- `juiz.js`: regras, limites de ângulo e textos de correção
- `leitor.js`: abre o vídeo e lê quadro a quadro; `pose.js`: IA
- `app.js`: telas, reprodução, voz; `store.js`: histórico local; `sw.js`: uso offline
- `docs/projeto.md`: decisões; `tests/`: `npm test`

## Terceiros
MediaPipe Tasks Vision 0.10.14 e Pose Landmarker Full (Google, Apache 2.0); fonte Barlow Condensed (OFL, `fonts/OFL.txt`).
