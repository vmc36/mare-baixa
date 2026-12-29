# Arquitetura

Módulos JavaScript nativos, sem etapa de compilação. O `index.html` aponta `three` para `game/vendor` por um *import map*.

## Arquivos

| Arquivo | Responsabilidade |
|---|---|
| `game/index.html` | Página, estilos e estrutura da interface |
| `game/game.js` | Regras, entrada, ferramentas, gavião, lojas, objetivos e ciclo principal |
| `game/world.js` | Relevo, areia, mar, céu, vegetação, construções, peixes e luz do dia |
| `game/animals.js` | Caramelo, gavião, siri e mariscos, esculpidos por código |
| `game/efeitos.js` | Ondas na beira, vento, ar, cor, reflexo do céu, anéis na água e tremor de câmera |
| `game/assets.js` | Carrega modelos e texturas; monta mãos e atendentes |
| `game/audio.js` | Todos os sons, gerados na hora com Web Audio |
| `game/icons.js` | Ícones em SVG |
| `game/assets/` | Modelos, texturas e créditos |
| `game/vendor/` | Three.js e utilitários |
| `prints/` | Capturas de tela |

## Ciclo principal

`frame()` roda a cada quadro: `step(dt)` atualiza o jogo, `probe()` renova uma face do reflexo do céu e a cena é desenhada. Se o jogo ficar abaixo de 38 quadros por segundo por um tempo, a resolução diminui sozinha.

## Mundo

- O mar fica em `-z` e a vila em `+z`; a unidade é o metro.
- `coast(x)` dá a linha da costa e `heightAt(x, z)` a altura do chão. A distância até a costa, `z - coast(x)`, organiza praia, mato, trilha, rua e pracinha.
- `PLACES` guarda os pontos de interesse e `walkable()` limita onde se anda.
- `U` reúne os valores que os shaders compartilham: tempo, maré, sol e cores do céu.
- `tideAt(hora, dia)`, em `game.js`, calcula a maré: ciclo de 12,4 h que atrasa 0,8 h por dia.

## Regras e balanceamento

As tabelas ficam no começo do `game.js`:

| Constante | O que define |
|---|---|
| `FISH` | Preço base, cor, tamanho e força de cada bicho |
| `TOOLS`, `EXTRAS` | Equipamentos, preços e descrições |
| `DAY` | Início e fim do dia; minutos reais por hora de jogo |
| `HAWK` | Intervalos e tempos do ataque do gavião |

- **Preço:** base × tamanho × frescor × procura do dia (0,85 a 1,2).
- **Frescor:** cai depois de 2 horas de jogo, até o mínimo de 35%. A caixa térmica desacelera a queda.
- **Briga com o peixe:** segurar o botão puxa e aumenta a tensão; se ela enche, a linha arrebenta. Solte quando o peixe disparar.
- **Gavião:** só ataca com o balde no chão e mais de um item dentro. O Caramelo tem 45% de chance de impedir cada mergulho.

## Progresso salvo

O estado `S` vai para o `localStorage`, na chave `mare-baixa-v1`. Ao carregar, ele é combinado com `fresh()`, então um campo novo com valor padrão não quebra jogos antigos. Mude a chave só se o formato ficar incompatível.

## Receitas

**Novo peixe:** acrescente em `FISH`, dê uma cor em `ICOL` e um peso em `choose()`, que decide o que morde.

**Nova ferramenta:** acrescente em `TOOLS`, `CATCH` e `icons.js`, crie o modelo na seção "Ferramentas na mão" e o comportamento em `tools()`. As teclas numéricas vão só até 6; ajuste o limite no `keydown`.

## Depuração

Em `localhost`, o console tem o objeto `__mb`:

```js
__mb.S.hour = 17          // muda a hora
__mb.S.money = 2000       // dá dinheiro
__mb.P.pos.set(0, 0, 0)   // move o jogador
__mb.fps                  // quadros por segundo
```

Alterações em `__mb.S` acabam gravadas no progresso salvo. Para recomeçar, use **Começar do zero** no menu.

Não há testes automatizados; as verificações até aqui foram feitas no navegador.
