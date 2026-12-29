# Técnicas do Fachwortschatz usadas no Maré Baixa

Fonte: [fachwortschatz.vercel.app](https://fachwortschatz.vercel.app/), uma base com 350 técnicas para jogos. As páginas serviram de referência; o código foi escrito para este jogo. O que é compartilhado está em `game/efeitos.js`.

## Implementadas (12)

| Técnica (página lida) | O que mudou | Onde | Como verificar |
|---|---|---|---|
| [Ondas de praia](https://fachwortschatz.vercel.app/conceitos/shoreline-waves) + [espuma](https://fachwortschatz.vercel.app/conceitos/water-foam) | A onda desacelera e quebra no raso, sobe a areia e recua; a renda de espuma some aos poucos | `SWASH` em efeitos.js; `BORE`, `LACE`, `terrain()`, `water()` em world.js | Fique na beira por 10 s: a borda avança e volta |
| [Cor por profundidade](https://fachwortschatz.vercel.app/conceitos/depth-based-water-color) | Cada cor se apaga no seu ritmo: raso transparente, meio turquesa, fundo azul. Relevo lido por pixel, sem dentes na margem | `water()` | Entre andando no mar |
| [Superfícies molhadas](https://fachwortschatz.vercel.app/conceitos/wet-surfaces) | Areia escurece, vira espelho e seca depois da onda; poças rasas na maré baixa | `terrain()` | Olhe a areia que a onda acabou de deixar, melhor às 17 h |
| [Reflexos na água](https://fachwortschatz.vercel.app/conceitos/water-reflections) | Água e areia refletem o céu real, com nuvens; o Fresnel dosa pelo ângulo | `skyProbe()` em efeitos.js | Olhe o mar rente e depois para baixo |
| [Ondulações](https://fachwortschatz.vercel.app/conceitos/water-ripples) | Anéis em volta de passos, boia, rede e respingos (até 8, por fórmula) | `ripple()`, `water()` | Ande no raso ou lance a linha |
| [Vento na folhagem](https://fachwortschatz.vercel.app/conceitos/foliage-wind-animation) | Rajadas de um só vento atravessam a praia; as sombras balançam junto | `WIND` em efeitos.js; `swayInto()` em world.js | Olhe os coqueiros por 10 s |
| [Translucidez da folha](https://fachwortschatz.vercel.app/conceitos/foliage-translucency) | Folha acende contra o sol; bordas mais lisas ([alpha to coverage](https://fachwortschatz.vercel.app/conceitos/alpha-to-coverage)) | `TRANSLUZ` | Na trilha às 7 h, olhe para o mar |
| [Perspectiva aérea](https://fachwortschatz.vercel.app/conceitos/aerial-perspective) | O longe clareia e azula por canal, antes da curva de cor | `patchChunks()` | Veja a mata distante |
| [Correção de cor](https://fachwortschatz.vercel.app/conceitos/color-grading) | Mais contraste e saturação, sem passe extra | `patchChunks()` | Compare com os prints antigos |
| [Tremor de câmera](https://fachwortschatz.vercel.app/conceitos/camera-shake) | *Game feel*: cavar, fisgar, lançar a rede, arrebentar a linha e ser roubado têm peso. Desliga com "reduzir movimento" do sistema | `shake` em efeitos.js; chamadas em game.js | Fisgue um peixe |
| [Som espacial](https://fachwortschatz.vercel.app/conceitos/spatial-audio) + [oclusão](https://fachwortschatz.vercel.app/conceitos/audio-occlusion) | O mar soa da beira e acompanha a onda; mato e vila abafam; gavião, cachorro, boia e respingos têm direção | `ambient()`, `at()` em audio.js | De fones, gire na beira e depois siga até a pracinha |
| [Descarte fora da tela](https://fachwortschatz.vercel.app/conceitos/frustum-culling) | Plantas em lotes por região; triângulos por quadro caíram de 35% a 64% nos pontos medidos | `scatter()` | `__mb.rend.info.render.triangles` |

**Algas secas:** as tirinhas viraram mantos de sargaço com fios, folhinhas e bolhas, em manchas que seguem a linha da maré e a inclinação da areia (`wrackTex()`, `wrack()`; ideia de densidade em [cobertura de chão](https://fachwortschatz.vercel.app/conceitos/ground-cover) e [dispersão procedural](https://fachwortschatz.vercel.app/conceitos/procedural-scattering)). As folhas caídas também foram refeitas.

## Desempenho

1280×720, escala 1, mediana de 60 quadros com espera da GPU, em ms (menos é melhor; 22 ms = 45 fps).

| Ponto | Antes | Depois |
|---|---|---|
| Praia | 11,6 | 11,2 |
| Beira d'água | 12,2 | 13,9 |
| Praia olhando a vila | 12,1 | 11,9 |
| Trilha | 10,7 | 9,9 |
| Pracinha | 9,7 | 10,9 |

Depois das correções, com a escala inicial de telas retina (1,5), também em 1280×720: beira 20,3 → 21,6 ms e praia 18,8 → 19,4 ms.

## Correções feitas depois do teste

- **Som do mar estourando na beira:** volume menor e limitador na saída (pico medido: 0,62, sem cortes).
- **Brilho do sol em manchas:** de perto, agora se parte em fios e faíscas.
- **Beira pesada em 1,5:** espuma, poças e relevo da areia só são calculados onde aparecem.
- **Anéis dos passos:** nascem à frente do jogador.
- **Cardumes:** deixaram de ser silhuetas pretas e têm corpo, nadadeiras e rabo que bate.
- **Defeitos antigos:** pontinhos no céu acima das moitas, tracinhos pretos na areia, estrelas quadradas, painéis sobrepostos em janela pequena e peixe preso ao gavião ao dormir.

## Descartadas

- **Oceano por FFT, ondas de Gerstner:** feitos para mar aberto; aqui o mar é raso e protegido.
- **Refração em tela, reflexo planar, SSR:** exigem desenhar a cena de novo; o ganho em água rasa não paga.
- **Cáusticas em grade:** o jogo já tem uma versão barata no fundo.
- **Bloom, raios de sol, SSAO, sombras de contato:** pedem passes de tela cheia e a perda da suavização atual.
- **AgX:** tira saturação; a praia pede cor viva.
- **Névoa por altura:** ar limpo de praia não pede.
- **Sombras de nuvem:** só alguns materiais receberiam, e mãos e casas destoariam.
- **Hitstop:** é para golpes; pausaria a briga com o peixe.
- **Texturização estocástica:** triplica as leituras; a areia já mistura duas escalas.
- **Resolução dinâmica:** o jogo já reduz a escala quando fica lento.
- **Aquecimento de shaders, pool de objetos:** sem travada medida que justifique.
