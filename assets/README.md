# Modelos e imagens

Arquivos de referência recuperados de Downloads em 14/12/2026. Os originais foram preservados.

| Arquivo | Conteúdo |
| --- | --- |
| [Dragapult](models/dragapult-deckbox.glb) | GLB com as animações `Open` e `Close` |
| [Rayquaza](models/deckbox-neon-rayquaza.glb) | GLB com a animação `Abrir deckbox`, originalmente chamado `Deckbox Neon Rayquaza.glb` |
| [Referência do Dragapult](images/dragapult-60-60.png) | Imagem de referência da deckbox com 60 cartas. As duas cópias em Downloads eram idênticas |

O histórico menciona uma versão proporcional do Dragapult. Não foi possível confirmar se o GLB recuperado corresponde a essa versão. Compare a geometria com a imagem e confira a trajetória da tampa antes de integrar o modelo.

## Conferência de 18/12/2026

O ZIP de continuidade inclui os três arquivos acima. Os dois modelos usam glTF 2.0. A leitura dos arquivos confirmou 23 malhas no Dragapult e 7 no Rayquaza, além das animações indicadas na tabela. O PNG mede 1172 × 1342 pixels.

Para a revisão visual, abra uma cópia de cada GLB em um visualizador compatível. Confira a escala das cartas, o eixo da tampa e a abertura. No Dragapult, reproduza também `Close` com a caixa cheia e compare com a imagem. Registre em [task.md](../task.md) se as cartas atravessam a tampa. Essa revisão ainda está pendente.

Os ícones e o logotipo ficam em `public/` no repositório completo. O Vite não publica automaticamente os materiais desta pasta.
