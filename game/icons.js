// Ícones do jogo: traço grosso, dois tons, herdam a cor do texto
const F = 'fill="currentColor" fill-opacity=".28"', S = 'fill="currentColor" stroke="none"';
const I = {
  mao: '<path d="M10 18V9a2 2 0 0 1 4 0v6-9a2 2 0 0 1 4 0v9-7.500a2 2 0 0 1 4 0V16v-2.500a2 2 0 0 1 4 0V20c0 5-3 8-8 8-4 0-6-2-8-5l-4-6c-1-2 1.700-3.300 3-2z" ' + F + '/>',
  ciscador: '<path d="M16 3v15M5 18h22M5 18v9M10.500 18v9M16 18v9M21.500 18v9M27 18v9"/>',
  puca: '<circle cx="20" cy="12" r="8" ' + F + '/><path d="M4 28l10-10M14 7l11 11M18 4.500 27.500 14M26 7 15 18M21.500 4.300 12.300 13.500"/>',
  vara: '<path d="M4 28 23 4M23 4v14a3 3 0 1 1-5.500 1.500"/>',
  molinete: '<path d="M4 28 24 3M24 3v14a3 3 0 1 1-5.500 1.500"/><circle cx="14" cy="22" r="4.500" ' + F + '/><path d="M18 23h4v3"/>',
  tarrafa: '<path d="M16 3 4 24q12 5 24 0z" ' + F + '/><path d="M16 3 12 26M16 3l4 23M11 12q5 2 10 0M7.500 18q8.500 3 17 0"/><g ' + S + '><circle cx="4" cy="25" r="2"/><circle cx="12" cy="27.500" r="2"/><circle cx="20" cy="27.500" r="2"/><circle cx="28" cy="25" r="2"/></g>',
  caixa: '<path d="M5 13h22v14H5zM3 7h26v6H3z" ' + F + '/><path d="M16 15.500v9M12 17.700l8 4.600M20 17.700l-8 4.600"/>',
  balde: '<path d="M6 13h20l-3 15H9z" ' + F + '/><path d="M6 13a10 9 0 0 1 20 0"/>',
  caramelo: '<path d="M9 9c2-3 12-3 14 0 2 4 2 9 0 12-2 4-4 6-7 6s-5-2-7-6c-2-3-2-8 0-12z" ' + F + '/><path d="M9 9C5 8 3 12 4 18c2 1 4 0 5-2M23 9c4-1 6 3 5 9-2 1-4 0-5-2M16 21v3"/><g ' + S + '><circle cx="12.500" cy="14.500" r="1.500"/><circle cx="19.500" cy="14.500" r="1.500"/><ellipse cx="16" cy="19.500" rx="2.600" ry="1.900"/></g>',
  jangada: '<path d="M13 3v19h15C27 13 21 7 13 3z" ' + F + '/><path d="M3 25h26M6 29h20"/>',
  marisco: '<path d="M16 28C8 25 4 19 4 14a12 10 0 0 1 24 0c0 5-4 11-12 14z" ' + F + '/><path d="M16 28V5M16 28 9 7M16 28l7-21"/>',
  siri: '<ellipse cx="16" cy="20" rx="8" ry="5.500" ' + F + '/><path d="M9 17 5 12M23 17l4-5M8 21l-5 1M9 24l-4 4M24 21l5 1M23 24l4 4M13 14v-2M19 14v-2"/><path d="M5 12c-3-3-1-8 3-8l-1 4 3-1c1 3-2 6-5 5zM27 12c3-3 1-8-3-8l1 4-3-1c-1 3 2 6 5 5z" ' + F + '/>',
  peixe: '<path d="M3 16c5-9 15-9 20 0-5 9-15 9-20 0z" ' + F + '/><path d="M22 16l7-6v12z" ' + F + '/><circle cx="8.500" cy="14.500" r="1.600" ' + S + '/><path d="M13 12q2.500 4 0 8"/>',
  chinelo: '<path d="M11 4c5-2 9 2 8 8-.500 4 1 6 1 10 0 4-2 6-5 6s-5-2-5-6-3-6-3-10c0-4 1-7 4-8z" ' + F + '/><path d="M13 8c-3 2-4 4-4 6M13 8c3 2 5 4 6 6"/>',
  moeda: '<circle cx="16" cy="16" r="12.500" ' + F + '/><path d="M20 12c-1-2-7-2.500-7.500.500-.500 3.500 7.500 2.500 7.500 6.500 0 3-7 3-8.500.500M16 8v16"/>',
  sol: '<circle cx="16" cy="16" r="6" ' + F + '/><path d="M16 3v3M16 26v3M3 16h3M26 16h3M6.800 6.800l2 2M23.200 23.200l2 2M25.200 6.800l-2 2M8.800 23.200l-2 2"/>',
  lua: '<path d="M25 20A11 11 0 1 1 13 6a9 9 0 0 0 12 14z" ' + F + '/>',
  sobe: '<path d="M16 26V7M8 14l8-8 8 8"/>', desce: '<path d="M16 6v19M8 18l8 8 8-8"/>',
  casa: '<path d="M7 14v14h18V14" ' + F + '/><path d="M3 16 16 4l13 12M13 28v-8h6v8"/>',
  loja: '<path d="M6 15v13h20V15" ' + F + '/><path d="M4 13 7 4h18l3 9a4 4 0 0 1-8 0 4 4 0 0 1-8 0 4 4 0 0 1-8 0zM12 28v-7h8v7"/>',
  trilha: '<path d="M17 14c1 5 1 9-1 14M17 14C13 8 8 8 4 12c5-1 9 0 13 2zM17 14c0-6 4-10 9-9-3 2-6 5-9 9zM17 14c5-3 10-1 12 4-4-3-8-4-12-4zM17 14C13 14 9 17 9 21c2-3 5-5 8-7z" ' + F + '/>',
  mouse: '<rect x="8" y="3" width="16" height="26" rx="8"/><path d="M16 3v10H8v-2a8 8 0 0 1 8-8z" ' + S + '/>',
  solta: '<rect x="8" y="3" width="16" height="26" rx="8"/><path d="M16 3v10M8 13h16M3 28 29 4"/>',
  anzol: '<circle cx="21" cy="5" r="2.500"/><path d="M21 8v12a6.500 6.500 0 0 1-13 0v-3l4.500 4"/>',
  gaviao: '<path d="M1 11c6-4 11-2 15 4 4-6 9-8 15-4-5 0-8 3-10 7l-3 3 1 7-3-2-3 2 1-7-3-3c-2-4-5-7-10-7z" ' + S + '/>',
  grito: '<path d="M5 12h5l9-7v22l-9-7H5z" ' + F + '/><path d="M23 11q3 5 0 10M26.500 7.500q5.500 8.500 0 17"/>',
  gelo: '<path d="M16 3v26M4.700 9.500l22.600 13M27.300 9.500l-22.600 13M12 5l4 3.500L20 5M12 27l4-3.500 4 3.500"/>',
  cadeado: '<rect x="6" y="14" width="20" height="14" rx="3" ' + F + '/><path d="M10 14v-4a6 6 0 0 1 12 0v4"/>',
  ok: '<path d="M5 17l7 7L27 8"/>', nao: '<path d="M7 7l18 18M25 7 7 25"/>',
  livro: '<path d="M16 8c-3-3-8-3-12-2v20c4-1 9-1 12 2 3-3 8-3 12-2V6c-4-1-9-1-12 2z" ' + F + '/><path d="M16 8v20"/>',
  onda: '<path d="M2 12q3.500-5 7 0t7 0 7 0 7 0M2 21q3.500-5 7 0t7 0 7 0 7 0"/>', fundo: '<path d="M2 8q3.500-5 7 0t7 0 7 0 7 0M16 14v13M10 21l6 6 6-6"/>',
  estrela: '<path d="M16 3l4 8.500 9 1-6.700 6.200L24 28l-8-4.600L8 28l1.700-9.300L3 12.500l9-1z" ' + F + '/>', olho: '<path d="M2 16c7-11 21-11 28 0-7 11-21 11-28 0z" ' + F + '/><circle cx="16" cy="16" r="4" ' + S + '/>',
  anda: '<path d="M16 3v26M3 16h26M12 7l4-4 4 4M12 25l4 4 4-4M7 12l-4 4 4 4M25 12l4 4-4 4"/>', corre: '<path d="M6 7l9 9-9 9M17 7l9 9-9 9"/>', som: '<path d="M5 12h5l8-7v22l-8-7H5z" ' + F + '/><path d="M23 11q3 5 0 10"/>'
};
export const ic = (n, c, x = '') => `<svg class="ic ${x}" viewBox="0 0 32 32" aria-hidden="true"${c ? ` style="color:${c}"` : ''}>${I[n] || I.peixe}</svg>`;
export const kbd = k => `<kbd>${k}</kbd>`;
