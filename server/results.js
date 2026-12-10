// Cálculo das conexões a partir da votação: cada pessoa ordena as pessoas com quem conversou
// (1º = 3 pts, 2º = 2 pts, 3º = 1 pt; do 4º em diante, quando houve trio, 0).
// Para cada par que conversou: pontuação = pontos que A deu a B + pontos que B deu a A.
// A conexão sugerida de cada pessoa é o par com maior pontuação mútua
// (desempate: quem te colocou mais alto; depois quem você colocou mais alto; se ainda empatar, a afinidade pelas
// respostas do questionário: os pontos da votação sempre decidem, o questionário só entra no lugar da sorte).
const POINTS = { 1: 3, 2: 2, 3: 1 };

/**
 * @param {Array<{round:number, members:number[]}>} groups
 * @param {Object<number, Object<number, number>>} rankings  pessoa -> pessoa votada -> posição
 * @param {number[]} personIds
 * @param {(a:number, b:number) => number|null} [affinity]  afinidade pelo questionário (0 a 1), só para desempate
 */
function computeResults({ groups, rankings, personIds, affinity = () => null }) {
  const partners = {}; // pessoa -> [{id, round}] (cada pessoa uma vez, na primeira viagem em que conversaram)
  for (const g of groups.slice().sort((a, b) => a.round - b.round)) {
    for (const a of g.members) for (const b of g.members) {
      if (a === b) continue;
      const list = (partners[a] = partners[a] || []);
      if (!list.some(x => x.id === b)) list.push({ id: b, round: g.round });
    }
  }
  const pts = (from, to) => POINTS[(rankings[from] || {})[to]] || 0;
  const out = {};
  for (const p of personIds) {
    const list = (partners[p] || []).map(({ id, round }) => {
      const mine = pts(p, id), theirs = pts(id, p);
      const aff = affinity(p, id);
      return { id, round, mine, theirs, score: mine + theirs, aff: aff === null ? null : Math.round(aff * 100) };
    });
    list.sort((a, b) => b.score - a.score || b.theirs - a.theirs || b.mine - a.mine || (b.aff ?? -1) - (a.aff ?? -1) || Math.random() - 0.5);
    const top = list[0] || null;
    out[p] = { match: top ? top.id : null, score: top ? top.score : 0, detail: list, mutual: 0 };
  }
  for (const p of personIds) {
    const m = out[p].match;
    if (m && out[m] && out[m].match === p) out[p].mutual = 1;
  }
  return out;
}

module.exports = { computeResults, POINTS };
