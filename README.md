# Maré Baixa

Simulador de pesca em primeira pessoa que roda no navegador, inspirado nas praias de Pernambuco. Cave mariscos na maré baixa, puxe peixe grande, venda na pracinha e não deixe o gavião levar seu almoço.

![Beira da praia, com a onda recuando sobre a areia](prints/tecnicas-beira.jpg)

## Como rodar

O jogo não precisa de instalação nem de compilação, só de um servidor de arquivos (abrir o `index.html` direto não funciona).

```bash
python3 -m http.server 5178 --directory game
```

Depois abra <http://localhost:5178> em um navegador de computador com WebGL 2. O jogo foi feito para teclado e mouse; não há controles de toque.

## Controles

| Tecla | Ação |
|---|---|
| `W` `A` `S` `D` ou setas | Andar (e guiar a jangada) |
| `Shift` | Correr |
| `C` | Andar de mansinho, para não espantar o siri |
| Mouse | Olhar; o botão esquerdo usa a ferramenta |
| `1` a `6` ou roda do mouse | Trocar de ferramenta |
| `E` | Interagir com lojas, casa e jangada |
| `F` | Gritar para espantar o gavião (olhe para ele) |
| `Tab` | Abrir a caderneta |
| `M` | Ligar ou desligar o som |
| `Esc` | Pausar |

Se o navegador não deixar o jogo capturar o mouse, clique e arraste para olhar.

## Como se joga

1. **Pesque.** De mãos vazias, procure os furinhos na areia molhada e segure o botão para cavar.
2. **Cuide do balde.** Enquanto você trabalha, ele fica no chão, e o gavião mergulha no item mais caro. O peixe também perde frescor com o tempo.
3. **Venda.** Siga a trilha entre os coqueiros até a pracinha. A Lia compra tudo na peixaria e paga um extra pelo pedido do dia.
4. **Melhore.** O Biu vende os equipamentos que abrem novos peixes.
5. **Durma.** O dia vai das 6h às 20h, cerca de 10 minutos reais. A maré e os preços mudam a cada dia.

O grande objetivo é chegar ao mar fundo e pescar a **cioba**. O progresso é salvo sozinho no navegador.

### Equipamentos

| Item | Preço | Para que serve |
|---|---:|---|
| Mãos | 0 | Marisco |
| Ciscador | 45 | Vários mariscos de uma vez |
| Puçá | 70 | Siri no raso |
| Vara de bambu | 130 | Saúna e carapeba |
| Caramelo | 160 | O cachorro late e ajuda a espantar o gavião |
| Caixa térmica | 220 | Leva 26 itens em vez de 12 e conserva o peixe |
| Tarrafa | 380 | Várias tainhas de um cardume |
| Molinete | 750 | Xaréu e camurim, com arremesso longo |
| Jangada | 1900 | Coroa de areia e mar fundo, onde vive a cioba |

## Imagens

| | |
|---|---|
| ![Cardume visto da água](prints/tecnicas-cardume.jpg) | ![Trilha entre coqueiros](prints/tecnicas-trilha.jpg) |
| ![Fim de tarde na praia](prints/tecnicas-fim-de-tarde.jpg) | ![Caramelo na areia](prints/animal-caramelo.jpg) |

## Documentação

- [Arquitetura](docs/ARQUITETURA.md): como o código está organizado e onde mexer.
- [Técnicas](TECNICAS.md): técnicas de água, vento, luz e som, com as referências e as medições.

## Créditos

- Motor 3D: [Three.js](https://threejs.org) (MIT), incluído em `game/vendor`.
- Mãos: `@webxr-input-profiles/assets`, da Amazon (MIT).
- Personagens: [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) (MIT).
- Plantas e texturas: [Poly Haven](https://polyhaven.com) (CC0).
- Fontes: Bowlby One e Barlow, carregadas do Google Fonts.

Licenças completas em [`game/assets/CREDITOS.txt`](game/assets/CREDITOS.txt) e [`game/vendor/THREE-LICENSE.txt`](game/vendor/THREE-LICENSE.txt). O código do jogo ainda não tem licença definida.
